import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { GatewayIntents, GatewayOpcode } from "@cord/shared/gateway";
import { createGatewayHub, type GatewayDeps, type GatewayTransport } from "./hub";

function createMockTransport() {
  const sent: Array<Record<string, unknown>> = [];
  const closed: Array<{ code?: number; reason?: string }> = [];
  const transport: GatewayTransport = {
    send(data) {
      sent.push(JSON.parse(data) as Record<string, unknown>);
    },
    close(code, reason) {
      closed.push({ code, reason });
    },
  };
  return { transport, sent, closed };
}

function createDeps(): GatewayDeps {
  return {
    resolveBotToken: vi.fn<GatewayDeps["resolveBotToken"]>(async (token) => {
      if (token === "valid-bot-token") {
        return {
          user: {
            id: "bot-1",
            username: "cordbot",
            name: "CordBot",
            isBot: true,
            status: "online" as const,
            customStatus: null,
          },
          botIntents: GatewayIntents.ALL,
        };
      }
      return null;
    }),
    getReadyPayload: vi.fn<GatewayDeps["getReadyPayload"]>(async (userId) => ({
      user: {
        id: userId,
        username: userId === "bot-1" ? "cordbot" : "alice",
        name: userId === "bot-1" ? "CordBot" : "Alice",
        isBot: userId === "bot-1",
        status: "online" as const,
        customStatus: null,
      },
      guildIds: ["guild-1"],
      dmChannelIds: ["dm-1"],
    })),
    getGuildMemberIds: vi.fn(async () => ["user-1", "bot-1"]),
    getChannelRecipientScope: vi.fn(async () => ({
      allowed: true,
      guildId: "guild-1",
      recipientIds: ["user-1", "user-2", "bot-1"],
    })),
    getRelatedUserIds: vi.fn(async () => ["user-2"]),
    updateUserStatus: vi.fn(async () => {}),
  };
}

describe("WebSocket Gateway hub", () => {
  const activeHubs: Array<ReturnType<typeof createGatewayHub>> = [];

  afterEach(() => {
    for (const hub of activeHubs) hub.destroy();
    activeHubs.length = 0;
  });

  it("sends HELLO on connect and ACKs HEARTBEAT", async () => {
    const hub = createGatewayHub(createDeps());
    activeHubs.push(hub);

    const mock = createMockTransport();
    const sockId = hub.handleConnect(mock.transport, null);

    expect(mock.sent[0]).toEqual({
      op: GatewayOpcode.HELLO,
      d: { heartbeatInterval: 30000 },
    });

    await hub.handleMessage(sockId, JSON.stringify({ op: GatewayOpcode.HEARTBEAT }));
    expect(mock.sent[1]).toEqual({ op: GatewayOpcode.HEARTBEAT_ACK });
  });

  it("rejects unauthenticated IDENTIFY with 4004", async () => {
    const hub = createGatewayHub(createDeps());
    activeHubs.push(hub);

    const mock = createMockTransport();
    const sockId = hub.handleConnect(mock.transport, null);

    await hub.handleMessage(sockId, JSON.stringify({ op: GatewayOpcode.IDENTIFY, d: {} }));
    expect(mock.closed[0]).toEqual({ code: 4004, reason: "Authentication required" });
  });

  it("identifies cookie user -> READY, handles TYPING_START & PRESENCE_UPDATE, and cleans up on disconnect", async () => {
    const deps = createDeps();
    const hub = createGatewayHub(deps);
    activeHubs.push(hub);

    const u1 = createMockTransport();
    const u2 = createMockTransport();

    const s1 = hub.handleConnect(u1.transport, {
      id: "user-1",
      username: "alice",
      name: "Alice",
      isBot: false,
      status: "online",
      customStatus: null,
    });
    const s2 = hub.handleConnect(u2.transport, {
      id: "user-2",
      username: "bob",
      name: "Bob",
      isBot: false,
      status: "online",
      customStatus: null,
    });

    await hub.handleMessage(s1, JSON.stringify({ op: GatewayOpcode.IDENTIFY }));
    await hub.handleMessage(s2, JSON.stringify({ op: GatewayOpcode.IDENTIFY }));

    const ready1 = u1.sent.find((m) => m.t === "READY");
    expect(ready1?.op).toBe(GatewayOpcode.DISPATCH);
    expect(hub.getPresenceMap(["user-1", "user-2"])).toEqual({
      "user-1": "online",
      "user-2": "online",
    });

    // Typing fans out to u2 but excludes sender u1
    await hub.handleMessage(
      s1,
      JSON.stringify({ op: GatewayOpcode.TYPING_START, d: { channelId: "ch-1" } }),
    );
    expect(u2.sent.some((m) => m.t === "TYPING_START")).toBe(true);
    expect(u1.sent.some((m) => m.t === "TYPING_START")).toBe(false);

    // Presence update persists and broadcasts
    await hub.handleMessage(
      s1,
      JSON.stringify({
        op: GatewayOpcode.PRESENCE_UPDATE,
        d: { status: "dnd", customStatus: "Coding" },
      }),
    );
    expect(deps.updateUserStatus).toHaveBeenCalledWith("user-1", "dnd", "Coding");
    expect(hub.getPresenceMap(["user-1"])["user-1"]).toBe("dnd");

    await hub.handleDisconnect(s1);
    expect(hub.getPresenceMap(["user-1"])["user-1"]).toBe("offline");
  });

  it("filters bot dispatches by requested Gateway intents", async () => {
    const hub = createGatewayHub(createDeps());
    activeHubs.push(hub);

    const botMock = createMockTransport();
    const sBot = hub.handleConnect(botMock.transport, null);

    // Bot subscribes ONLY to GUILDS (not GUILD_MESSAGES)
    await hub.handleMessage(
      sBot,
      JSON.stringify({
        op: GatewayOpcode.IDENTIFY,
        d: { token: "Bot valid-bot-token", intents: GatewayIntents.GUILDS },
      }),
    );
    expect(botMock.sent.some((m) => m.t === "READY")).toBe(true);

    await hub.dispatchToChannel("ch-1", "MESSAGE_CREATE", { id: "msg-1" }, GatewayIntents.GUILD_MESSAGES);
    expect(botMock.sent.some((m) => m.t === "MESSAGE_CREATE")).toBe(false);

    await hub.dispatchToGuild("guild-1", "CHANNEL_CREATE", { id: "ch-2" }, GatewayIntents.GUILDS);
    expect(botMock.sent.some((m) => m.t === "CHANNEL_CREATE")).toBe(true);

    // Non-optional bot events (intent = 0) such as INTERACTION_CREATE always arrive
    hub.dispatchToUsers(["bot-1"], "INTERACTION_CREATE", { commandName: "ping" }, 0);
    expect(botMock.sent.some((m) => m.t === "INTERACTION_CREATE")).toBe(true);
  });
});
