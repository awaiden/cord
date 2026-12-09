import { GatewayOpcode, type WebSocketLike } from "@cord/bot-sdk";
import {
  DEFAULT_EVERYONE_PERMISSIONS,
  PermissionFlags,
  serializePermissions,
} from "@cord/shared/permissions";
import { describe, expect, it, vi } from "vite-plus/test";
import { createModBot, DEV_MODBOT_TOKEN } from "./index";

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

describe("@cord/modbot standalone bot package", () => {
  it("syncs 6 moderation commands, enforces permissions & role hierarchy, and runs automod", async () => {
    let wsInstance: FakeWebSocket | null = null;
    const sentMessages: Array<{ channelId: string; body: Record<string, unknown> }> = [];
    const deletedMessageIds: string[] = [];
    const kickedUserIds: string[] = [];
    const bannedUsers: Array<{ userId: string; reason?: string }> = [];
    const pinnedMessageIds: string[] = [];
    let syncedCommands: Array<{ name: string }> = [];

    const roles = [
      {
        id: "r-everyone",
        guildId: "g-1",
        name: "@everyone",
        color: "#99aab5",
        position: 0,
        permissions: serializePermissions(DEFAULT_EVERYONE_PERMISSIONS),
        hoist: false,
        mentionable: false,
        isEveryone: true,
        managedBotId: null,
      },
      {
        id: "r-vip",
        guildId: "g-1",
        name: "VIP",
        color: "#f59e0b",
        position: 10,
        permissions: serializePermissions(DEFAULT_EVERYONE_PERMISSIONS),
        hoist: true,
        mentionable: true,
        isEveryone: false,
        managedBotId: null,
      },
      {
        id: "r-mod",
        guildId: "g-1",
        name: "Moderator",
        color: "#6366f1",
        position: 20,
        permissions: serializePermissions(
          DEFAULT_EVERYONE_PERMISSIONS |
            PermissionFlags.MANAGE_MESSAGES |
            PermissionFlags.KICK_MEMBERS |
            PermissionFlags.BAN_MEMBERS,
        ),
        hoist: true,
        mentionable: true,
        isEveryone: false,
        managedBotId: null,
      },
      {
        id: "r-admin",
        guildId: "g-1",
        name: "Admin",
        color: "#ef4444",
        position: 30,
        permissions: serializePermissions(PermissionFlags.ADMINISTRATOR),
        hoist: true,
        mentionable: true,
        isEveryone: false,
        managedBotId: null,
      },
    ];

    const fakeFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};

      if (url.pathname === "/api/bots/@me/commands" && method === "PUT") {
        syncedCommands = body.commands as Array<{ name: string }>;
        return new Response(JSON.stringify({ commands: syncedCommands }), { status: 200 });
      }
      if (url.pathname === "/api/guilds/g-1") {
        return new Response(
          JSON.stringify({
            guild: {
              id: "g-1",
              name: "Cord HQ",
              description: "Community",
              ownerId: "u-alice",
              systemChannelId: "ch-1",
            },
            roles,
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/api/guilds/g-1/members") {
        return new Response(
          JSON.stringify({
            members: [
              {
                userId: "u-alice",
                roleIds: ["r-admin"],
                user: { id: "u-alice", name: "Alice", username: "alice", isBot: false },
              },
              {
                userId: "u-bob",
                roleIds: ["r-vip"],
                user: { id: "u-bob", name: "Bob", username: "bob", isBot: false },
              },
              {
                userId: "u-charlie",
                roleIds: ["r-mod"],
                user: { id: "u-charlie", name: "Charlie", username: "charlie", isBot: false },
              },
              {
                userId: "u-dave",
                roleIds: ["r-admin"],
                user: { id: "u-dave", name: "Dave", username: "dave", isBot: false },
              },
              {
                userId: "bot-modbot",
                roleIds: [],
                user: { id: "bot-modbot", name: "ModBot", username: "modbot", isBot: true },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/api/guilds/g-1/roles") {
        return new Response(JSON.stringify({ roles }), { status: 200 });
      }
      if (url.pathname === "/api/guilds/g-1/channels") {
        return new Response(JSON.stringify({ channels: [{}, {}] }), { status: 200 });
      }
      if (url.pathname === "/api/guilds/g-1/members/u-bob/kick" && method === "POST") {
        kickedUserIds.push("u-bob");
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url.pathname === "/api/guilds/g-1/bans/u-bob" && method === "POST") {
        bannedUsers.push({ userId: "u-bob", reason: body.reason as string | undefined });
        return new Response(JSON.stringify({ ban: { userId: "u-bob" } }), { status: 200 });
      }
      if (url.pathname === "/api/channels/ch-general/messages" && method === "GET") {
        return new Response(
          JSON.stringify({
            messages: [
              { id: "inv-purge", pinned: false },
              { id: "m-10", pinned: false },
              { id: "m-9", pinned: true },
              { id: "m-8", pinned: false },
            ],
            hasMore: false,
            nextCursor: null,
          }),
          { status: 200 },
        );
      }
      const deleteMatch = /^\/api\/channels\/[^/]+\/messages\/([^/]+)$/.exec(url.pathname);
      if (deleteMatch && method === "DELETE") {
        deletedMessageIds.push(deleteMatch[1]!);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      const pinMatch = /^\/api\/channels\/[^/]+\/messages\/([^/]+)\/pin$/.exec(url.pathname);
      if (pinMatch && method === "PUT") {
        pinnedMessageIds.push(pinMatch[1]!);
        return new Response(JSON.stringify({ message: { id: pinMatch[1]!, pinned: true } }), {
          status: 200,
        });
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
              authorId: "bot-modbot",
              content: body.content,
            },
          }),
          { status: 201 },
        );
      }

      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const bot = await createModBot({
      token: DEV_MODBOT_TOKEN,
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
                  id: "bot-modbot",
                  username: "modbot",
                  name: "ModBot",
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
      "ban",
      "kick",
      "modhelp",
      "modinfo",
      "pin",
      "purge",
    ]);

    const ws = wsInstance!;
    let seq = 2;
    const invokeAs = async (
      actor: { id: string; name: string; username: string },
      commandName: string,
      args: Record<string, string> = {},
    ) => {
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
          botId: "bot-app-modbot",
          botUserId: "bot-modbot",
          args,
          invocationMessageId: `inv-${commandName}`,
          user: { ...actor, isBot: false },
        },
      });
      await new Promise((r) => setTimeout(r, 20));
    };

    const alice = { id: "u-alice", name: "Alice", username: "alice" };
    const bob = { id: "u-bob", name: "Bob", username: "bob" };
    const charlie = { id: "u-charlie", name: "Charlie", username: "charlie" };

    // Unauthorized user (Bob) cannot run /ban, /kick, /purge, or /pin
    await invokeAs(bob, "ban", { username: "charlie" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("don't have permission");
    expect(bannedUsers).toHaveLength(0);

    await invokeAs(bob, "kick", { username: "charlie" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("don't have permission");
    expect(kickedUserIds).toHaveLength(0);

    await invokeAs(bob, "purge", { count: "5" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("don't have permission");
    expect(deletedMessageIds).toHaveLength(0);

    await invokeAs(bob, "pin", { message_id: "m-42" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("don't have permission");
    expect(pinnedMessageIds).toHaveLength(0);

    // Moderator (Charlie, pos 20) cannot ban Admin (Dave, pos 30) or Owner (Alice)
    await invokeAs(charlie, "ban", { username: "dave" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("equal or higher role");
    expect(bannedUsers).toHaveLength(0);

    await invokeAs(charlie, "ban", { username: "alice" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("equal or higher role");
    expect(bannedUsers).toHaveLength(0);

    // Moderator (Charlie, pos 20) can ban VIP (Bob, pos 10)
    await invokeAs(charlie, "ban", { username: "bob", reason: "Repeated spam" });
    expect(bannedUsers).toEqual([{ userId: "u-bob", reason: "Repeated spam" }]);
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Banned **@bob**");

    // Owner (Alice) can run /purge, /kick, /pin, /modinfo, /modhelp
    await invokeAs(alice, "purge", { count: "5" });
    expect(deletedMessageIds).toEqual(["m-10", "m-8"]);
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Deleted **2** message(s)");

    await invokeAs(alice, "kick", { username: "@bob", reason: "Spamming" });
    expect(kickedUserIds).toEqual(["u-bob"]);
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Kicked **@bob**");

    await invokeAs(alice, "pin", { message_id: "m-42" });
    expect(pinnedMessageIds).toEqual(["m-42"]);
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Pinned message `m-42`");

    await invokeAs(alice, "modinfo");
    const info = String(sentMessages.at(-1)?.body.content);
    expect(info).toContain("Humans:** 4");
    expect(info).toContain("Bots:** 1");

    await invokeAs(alice, "modhelp");
    expect(String(sentMessages.at(-1)?.body.content)).toContain("ModBot Commands");

    // Automod event
    ws.serverSend({
      op: GatewayOpcode.DISPATCH,
      t: "MESSAGE_CREATE",
      s: seq++,
      d: {
        id: "m-bad",
        channelId: "ch-general",
        authorId: "u-bob",
        content: "Check out http://scam-link.example/free",
        type: "default",
        replyToId: null,
        pinned: false,
        editedAt: null,
        metadata: null,
        createdAt: new Date().toISOString(),
        author: { id: "u-bob", name: "Bob", username: "bob", isBot: false },
        attachments: [],
        reactions: [],
        replyTo: null,
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    expect(deletedMessageIds).toContain("m-bad");
    expect(String(sentMessages.at(-1)?.body.content)).toContain("automod filter");

    bot.disconnect();
  });
});
