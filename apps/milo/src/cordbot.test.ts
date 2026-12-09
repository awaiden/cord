import { GatewayOpcode, type WebSocketLike } from "@cord/bot-sdk";
import { describe, expect, it, vi } from "vite-plus/test";
import { createCordBot, DEV_CORDBOT_TOKEN } from "./index";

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

describe("@cord/cordbot standalone bot package", () => {
  it("syncs 5 slash commands, handles /ping, /roll, /poll, /serverinfo, /help, and greets new members", async () => {
    let wsInstance: FakeWebSocket | null = null;
    const sentMessages: Array<{ channelId: string; body: Record<string, unknown> }> = [];
    const addedReactions: string[] = [];
    let syncedCommands: Array<{ name: string }> = [];

    const fakeFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};

      if (url.pathname === "/api/bots/@me/commands" && method === "PUT") {
        syncedCommands = body.commands as Array<{ name: string }>;
        return new Response(JSON.stringify({ commands: syncedCommands }), { status: 200 });
      }
      if (url.pathname === "/api/me") {
        return new Response(
          JSON.stringify({
            user: { id: "bot-cordbot", name: "CordBot", username: "cordbot", isBot: true },
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/api/guilds/g-1") {
        return new Response(
          JSON.stringify({
            guild: {
              id: "g-1",
              name: "Cord HQ",
              description: "Community server",
              systemChannelId: "ch-welcome",
            },
            roles: [],
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/api/guilds/g-1/members") {
        return new Response(JSON.stringify({ members: [{}, {}, {}] }), { status: 200 });
      }
      if (url.pathname === "/api/guilds/g-1/channels") {
        return new Response(JSON.stringify({ channels: [{}, {}, {}, {}] }), { status: 200 });
      }
      if (url.pathname === "/api/guilds/g-1/roles") {
        return new Response(JSON.stringify({ roles: [{}, {}] }), { status: 200 });
      }
      if (url.pathname === "/api/guilds/g-1/events") {
        return new Response(JSON.stringify({ events: [{}] }), { status: 200 });
      }
      const msgMatch = /^\/api\/channels\/([^/]+)\/messages$/.exec(url.pathname);
      if (msgMatch && method === "POST") {
        const channelId = msgMatch[1]!;
        sentMessages.push({ channelId, body });
        return new Response(
          JSON.stringify({
            message: {
              id: `m-${sentMessages.length}`,
              channelId,
              authorId: "bot-cordbot",
              content: body.content,
            },
          }),
          { status: 201 },
        );
      }
      const reactMatch = /^\/api\/channels\/[^/]+\/messages\/[^/]+\/reactions\/(.+)$/.exec(
        url.pathname,
      );
      if (reactMatch && method === "PUT") {
        addedReactions.push(decodeURIComponent(reactMatch[1]!));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const bot = await createCordBot({
      token: DEV_CORDBOT_TOKEN,
      baseUrl: "http://localhost:3000",
      fetchImpl: fakeFetch,
      createWebSocket: () => {
        const ws = new FakeWebSocket();
        wsInstance = ws;
        queueMicrotask(() => {
          ws.serverSend({ op: GatewayOpcode.HELLO, d: { heartbeatInterval: 30_000 } });
          queueMicrotask(() => {
            ws.serverSend({
              op: GatewayOpcode.DISPATCH,
              t: "READY",
              s: 1,
              d: {
                user: {
                  id: "bot-cordbot",
                  username: "cordbot",
                  name: "CordBot",
                  isBot: true,
                  status: "online",
                  customStatus: null,
                },
                guildIds: ["g-1"],
                dmChannelIds: [],
              },
            });
          });
        });
        return ws;
      },
    });

    await bot.connect();
    await new Promise((r) => setTimeout(r, 15));

    expect(syncedCommands.map((c) => c.name)).toEqual([
      "help",
      "ping",
      "poll",
      "roll",
      "serverinfo",
    ]);

    const ws = wsInstance!;
    let seq = 2;
    const invoke = async (commandName: string, args: Record<string, string> = {}) => {
      ws.serverSend({
        op: GatewayOpcode.DISPATCH,
        t: "INTERACTION_CREATE",
        s: seq++,
        d: {
          id: `ix-${seq}`,
          type: "slash_command",
          guildId: "g-1",
          channelId: "ch-general",
          commandId: `cmd-${commandName}`,
          commandName,
          botId: "bot-app-cordbot",
          botUserId: "bot-cordbot",
          args,
          invocationMessageId: `inv-${commandName}`,
          user: { id: "u-alice", name: "Alice", username: "alice", isBot: false },
        },
      });
      await new Promise((r) => setTimeout(r, 20));
    };

    await invoke("ping");
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Pong! Gateway operational");

    await invoke("roll", { sides: "20" });
    expect(String(sentMessages.at(-1)?.body.content)).toMatch(/🎲 Rolled \*\*\d+\*\* \(1–20\)/);

    await invoke("poll", { question: "Ship monorepo?", options: "Yes, Definitely, Ship it" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("📊 **Poll: Ship monorepo?**");
    expect(addedReactions).toEqual(["1️⃣", "2️⃣", "3️⃣"]);

    await invoke("serverinfo");
    const infoText = String(sentMessages.at(-1)?.body.content);
    expect(infoText).toContain("Cord HQ — Server Info");
    expect(infoText).toContain("Members:** 3");
    expect(infoText).toContain("Channels:** 4");

    await invoke("help");
    expect(String(sentMessages.at(-1)?.body.content)).toContain("🤖 **CordBot Commands**");

    // Member welcome event
    ws.serverSend({
      op: GatewayOpcode.DISPATCH,
      t: "GUILD_MEMBER_ADD",
      s: seq++,
      d: {
        guildId: "g-1",
        userId: "u-charlie",
        user: { id: "u-charlie", name: "Charlie", username: "charlie", isBot: false },
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    const welcomeMsg = sentMessages.find((m) => m.channelId === "ch-welcome");
    expect(String(welcomeMsg?.body.content)).toContain("Welcome to **Cord HQ**, @charlie!");

    bot.disconnect();
  });
});
