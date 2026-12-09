import { GatewayIntents, GatewayOpcode } from "@cord/shared/gateway";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  buildPollPayload,
  CordBotClient,
  CordRestClient,
  CordRestError,
  deriveGatewayUrl,
  SlashCommandBuilder,
  type WebSocketLike,
} from "./index";

class FakeWebSocket implements WebSocketLike {
  readyState = 1;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  readonly sent: Array<Record<string, unknown>> = [];

  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }

  close(code = 1000, reason = ""): void {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }

  serverSend(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

describe("@cord/bot-sdk REST & Builders", () => {
  it("normalizes Bot authorization header, retries 429 rate limits, and surfaces CordRestError", async () => {
    const calls: Array<{ url: string; auth: string | null }> = [];
    let attempt = 0;

    const fakeFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({ url, auth: headers.get("Authorization") });
      attempt += 1;

      if (attempt === 1) {
        return new Response(JSON.stringify({ error: "Too Many Requests" }), {
          status: 429,
          headers: { "Retry-After": "0.01" },
        });
      }

      if (url.endsWith("/api/me")) {
        return new Response(
          JSON.stringify({
            user: { id: "bot-1", name: "CordBot", username: "cordbot", isBot: true },
          }),
          { status: 200 },
        );
      }

      return new Response(JSON.stringify({ error: "Forbidden channel" }), { status: 403 });
    });

    const rest = new CordRestClient({
      token: "Bot secret_token_123",
      baseUrl: "http://localhost:3000/",
      defaultRetryDelayMs: 10,
      fetchImpl: fakeFetch,
    });

    const me = await rest.getMe();
    expect(me.user.username).toBe("cordbot");
    expect(calls).toHaveLength(2);
    expect(calls[0]?.auth).toBe("Bot secret_token_123");
    expect(calls[0]?.url).toBe("http://localhost:3000/api/me");

    await expect(rest.sendMessage("ch-denied", "hello")).rejects.toMatchObject({
      name: "CordRestError",
      status: 403,
      message: "Forbidden channel",
    } satisfies Partial<CordRestError>);
  });

  it("builds slash command definitions and poll payloads cleanly", () => {
    const cmd = new SlashCommandBuilder("Roll", "Roll a die")
      .addOption("sides", "Number of sides", false)
      .toJSON();
    expect(cmd).toEqual({
      name: "roll",
      description: "Roll a die",
      options: [{ name: "sides", description: "Number of sides", required: false }],
    });

    const poll = buildPollPayload("Favorite runtime?", "Bun, Node, Deno");
    expect(poll.options).toEqual(["Bun", "Node", "Deno"]);
    expect(poll.reactions).toEqual(["1️⃣", "2️⃣", "3️⃣"]);
    expect(poll.content).toContain("📊 **Poll: Favorite runtime?**");
  });

  it("derives ws:// and wss:// gateway URLs accurately", () => {
    expect(deriveGatewayUrl("http://127.0.0.1:3000")).toBe("ws://127.0.0.1:3000/gateway");
    expect(deriveGatewayUrl("https://cord.example.com/")).toBe("wss://cord.example.com/gateway");
  });
});

describe("@cord/bot-sdk Gateway & CordBotClient", () => {
  it("completes HELLO -> IDENTIFY -> READY, syncs commands, and routes INTERACTION_CREATE", async () => {
    const sockets: FakeWebSocket[] = [];
    const restCalls: Array<{ method: string; url: string; body: unknown }> = [];

    const fakeFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      restCalls.push({ method, url, body });

      if (url.endsWith("/api/bots/@me/commands")) {
        return new Response(JSON.stringify({ commands: body.commands }), { status: 200 });
      }
      if (url.includes("/messages") && method === "POST") {
        return new Response(
          JSON.stringify({
            message: {
              id: "msg-reply-1",
              channelId: "ch-general",
              authorId: "bot-user-1",
              content: body.content,
              replyToId: body.replyToId,
            },
          }),
          { status: 201 },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const bot = new CordBotClient({
      token: "my_bot_token",
      baseUrl: "http://localhost:3000",
      intents: GatewayIntents.GUILDS | GatewayIntents.GUILD_MEMBERS,
      fetchImpl: fakeFetch,
      createWebSocket: () => {
        const ws = new FakeWebSocket();
        sockets.push(ws);
        queueMicrotask(() => {
          ws.serverSend({ op: GatewayOpcode.HELLO, d: { heartbeatInterval: 30_000 } });
          queueMicrotask(() => {
            ws.serverSend({
              op: GatewayOpcode.DISPATCH,
              t: "READY",
              s: 1,
              d: {
                user: {
                  id: "bot-user-1",
                  username: "cordbot",
                  name: "CordBot",
                  isBot: true,
                  status: "online",
                  customStatus: null,
                },
                guildIds: ["guild-1"],
                dmChannelIds: [],
              },
            });
          });
        });
        return ws;
      },
    });

    bot.command({ name: "ping", description: "Health check" }, async (ctx) => {
      const msg = await ctx.reply(`Pong, @${ctx.user.username}!`);
      await ctx.react(msg.id, "🏓");
    });

    const ready = await bot.connect();
    expect(ready.user.id).toBe("bot-user-1");

    const ws = sockets[0]!;
    expect(ws.sent[0]).toEqual({
      op: GatewayOpcode.IDENTIFY,
      d: {
        token: "Bot my_bot_token",
        intents: GatewayIntents.GUILDS | GatewayIntents.GUILD_MEMBERS,
      },
    });

    // Give READY command sync microtask a turn
    await new Promise((r) => setTimeout(r, 10));
    expect(restCalls.some((c) => c.method === "PUT" && c.url.endsWith("/api/bots/@me/commands"))).toBe(
      true,
    );

    // Simulate slash command interaction from server
    ws.serverSend({
      op: GatewayOpcode.DISPATCH,
      t: "INTERACTION_CREATE",
      s: 2,
      d: {
        id: "ix-1",
        type: "slash_command",
        guildId: "guild-1",
        channelId: "ch-general",
        commandId: "cmd-ping",
        commandName: "ping",
        botId: "bot-app-1",
        botUserId: "bot-user-1",
        args: {},
        invocationMessageId: "msg-invoke-99",
        user: { id: "u-alice", name: "Alice", username: "alice", isBot: false },
      },
    });

    await new Promise((r) => setTimeout(r, 15));

    const postCall = restCalls.find(
      (c) => c.method === "POST" && c.url.endsWith("/api/channels/ch-general/messages"),
    );
    expect(postCall?.body).toEqual({
      content: "Pong, @alice!",
      replyToId: "msg-invoke-99",
    });

    const reactCall = restCalls.find((c) => c.method === "PUT" && c.url.includes("/reactions/"));
    expect(reactCall?.url).toContain(encodeURIComponent("🏓"));

    // Dynamic registerCommand / unregisterCommand while ready
    await bot.registerCommand({ name: "status", description: "Show status" }, async (ctx) => {
      await ctx.reply("All systems nominal");
    });
    expect(bot.getRegisteredCommands().map((c) => c.name)).toEqual(["ping", "status"]);
    const syncCallsAfterRegister = restCalls.filter(
      (c) => c.method === "PUT" && c.url.endsWith("/api/bots/@me/commands"),
    );
    expect(syncCallsAfterRegister).toHaveLength(2);

    await bot.unregisterCommand("ping");
    expect(bot.getRegisteredCommands().map((c) => c.name)).toEqual(["status"]);
    const syncCallsAfterUnregister = restCalls.filter(
      (c) => c.method === "PUT" && c.url.endsWith("/api/bots/@me/commands"),
    );
    expect(syncCallsAfterUnregister).toHaveLength(3);

    bot.disconnect();
    expect(bot.getState()).toBe("closed");
  });

  it("rejects connect() immediately without reconnect loop on 4004 auth failure", async () => {
    const bot = new CordBotClient({
      token: "bad_token",
      baseUrl: "http://localhost:3000",
      minReconnectDelayMs: 10,
      createWebSocket: () => {
        const ws = new FakeWebSocket();
        queueMicrotask(() => {
          ws.close(4004, "Authentication failed");
        });
        return ws;
      },
    });
    bot.onError(() => {});

    await expect(bot.connect()).rejects.toThrow(/4004/);
    expect(bot.getState()).toBe("closed");
  });

  it("covers extended REST endpoints (profile, bans, roles, channels, pins, events, invites, DMs, uploads)", async () => {
    const calls: Array<{ method: string; path: string; contentType: string | null }> = [];

    const fakeFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      calls.push({
        method: init?.method ?? "GET",
        path: url.pathname + url.search,
        contentType: headers.get("Content-Type"),
      });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const bot = new CordBotClient({
      token: "my_bot_token",
      baseUrl: "http://localhost:3000",
      fetchImpl: fakeFetch,
    });

    await bot.rest.updateMe({ customStatus: "Online" });
    await bot.rest.searchUsers("alice");
    await bot.rest.updateGuild("g-1", { name: "Cord HQ" });
    await bot.rest.leaveGuild("g-1");
    await bot.rest.listBans("g-1");
    await bot.rest.unbanMember("g-1", "u-2");
    await bot.rest.listGuildCommands("g-1");
    await bot.rest.updateChannel("ch-1", { topic: "Updated" });
    await bot.rest.deleteChannel("ch-1");
    await bot.rest.upsertChannelOverwrite("ch-1", { targetType: "role", targetId: "r-1", allow: "1" });
    await bot.rest.deleteChannelOverwrite("ch-1", "r-1");
    await bot.rest.markChannelRead("ch-1", "m-1");
    await bot.rest.listPinnedMessages("ch-1");
    await bot.rest.createRole("g-1", { name: "Helper" });
    await bot.rest.updateRole("g-1", "r-1", { name: "Mod" });
    await bot.rest.reorderRoles("g-1", ["r-1"]);
    await bot.rest.deleteRole("g-1", "r-1");
    await bot.rest.updateEvent("g-1", "ev-1", { status: "active" });
    await bot.rest.deleteEvent("g-1", "ev-1");
    await bot.rest.rsvpEvent("g-1", "ev-1");
    await bot.rest.cancelRsvpEvent("g-1", "ev-1");
    await bot.rest.listInvites("g-1");
    await bot.rest.createInvite("g-1", { maxUses: 5 });
    await bot.rest.getInvite("cordhq");
    await bot.rest.deleteInvite("cordhq");
    await bot.rest.listDms();
    await bot.rest.createDm("u-1");
    await bot.rest.createGroupDm("Squad", ["u-1"]);
    await bot.rest.addGroupDmRecipient("dm-1", "u-2");
    await bot.rest.removeGroupDmRecipient("dm-1", "u-2");
    await bot.rest.uploadFile(new Blob(["hello"], { type: "text/plain" }), "hello.txt");

    expect(bot.rest.getUploadUrl("up-1")).toBe("http://localhost:3000/api/uploads/up-1");
    expect(calls.find((c) => c.path === "/api/uploads")?.contentType).toBeNull();
    expect(calls.find((c) => c.path === "/api/me")?.method).toBe("PATCH");
    expect(calls.find((c) => c.path === "/api/users/search?q=alice")?.method).toBe("GET");
    expect(calls.find((c) => c.path === "/api/channels/ch-1/messages/pins")?.method).toBe("GET");
  });
});
