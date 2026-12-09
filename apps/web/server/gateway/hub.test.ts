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
    getGuildMemberIds: vi.fn(async () => ["user-1", "user-2", "bot-1"]),
    getChannelRecipientScope: vi.fn(async () => ({
      allowed: true,
      guildId: "guild-1",
      recipientIds: ["user-1", "user-2", "bot-1"],
    })),
    getRelatedUserIds: vi.fn(async () => ["user-2"]),
    updateUserStatus: vi.fn(async () => {}),
    canJoinVoiceChannel: vi.fn(async (channelId: string) => {
      if (channelId === "voice-denied") {
        return { allowed: false, canSpeak: false, guildId: "guild-1" };
      }
      if (channelId === "voice-muted") {
        return { allowed: true, canSpeak: false, guildId: "guild-1" };
      }
      return { allowed: true, canSpeak: true, guildId: "guild-1" };
    }),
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

  it("handles VOICE_STATE_UPDATE join/switch/leave, permission enforcement, and disconnect cleanup", async () => {
    const hub = createGatewayHub(createDeps());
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

    // Denied channel is ignored
    await hub.handleMessage(
      s1,
      JSON.stringify({
        op: GatewayOpcode.VOICE_STATE_UPDATE,
        d: { guildId: "guild-1", channelId: "voice-denied", selfMute: false, selfDeaf: false },
      }),
    );
    expect(u1.sent.some((m) => m.t === "VOICE_STATE_UPDATE")).toBe(false);

    // Channel without SPEAK forces selfMute = true
    await hub.handleMessage(
      s1,
      JSON.stringify({
        op: GatewayOpcode.VOICE_STATE_UPDATE,
        d: { guildId: "guild-1", channelId: "voice-muted", selfMute: false, selfDeaf: false },
      }),
    );
    const mutedJoin = u1.sent.find((m) => m.t === "VOICE_STATE_UPDATE");
    expect((mutedJoin?.d as { selfMute: boolean; channelId: string } | undefined)?.selfMute).toBe(
      true,
    );

    // Switching to another channel leaves old channel and joins new one
    await hub.handleMessage(
      s1,
      JSON.stringify({
        op: GatewayOpcode.VOICE_STATE_UPDATE,
        d: { guildId: "guild-1", channelId: "voice-1", selfMute: false, selfDeaf: false },
      }),
    );
    const voiceEventsU1 = u1.sent.filter((m) => m.t === "VOICE_STATE_UPDATE");
    expect(voiceEventsU1.some((m) => (m.d as { channelId: string | null }).channelId === null)).toBe(true);
    expect(voiceEventsU1.some((m) => (m.d as { channelId: string | null }).channelId === "voice-1")).toBe(true);

    // New user connecting receives voiceStates in READY
    const u3 = createMockTransport();
    const s3 = hub.handleConnect(u3.transport, {
      id: "user-3",
      username: "charlie",
      name: "Charlie",
      isBot: false,
      status: "online",
      customStatus: null,
    });
    await hub.handleMessage(s3, JSON.stringify({ op: GatewayOpcode.IDENTIFY }));
    const ready3 = u3.sent.find((m) => m.t === "READY");
    const readyVoice = (ready3?.d as { voiceStates?: Record<string, unknown[]> } | undefined)
      ?.voiceStates;
    expect(readyVoice?.["voice-1"]?.length).toBe(1);

    // Disconnect cleans up voice state
    await hub.handleDisconnect(s1);
    const leaveBroadcast = u2.sent
      .filter((m) => m.t === "VOICE_STATE_UPDATE")
      .find((m) => (m.d as { channelId: string | null }).channelId === null);
    expect(leaveBroadcast).toBeDefined();
  });

  it("relays VOICE_SIGNAL only between co-participants and manages VOICE_MEDIA_STATE", async () => {
    const hub = createGatewayHub(createDeps());
    activeHubs.push(hub);

    const u1 = createMockTransport();
    const bot = createMockTransport();
    const s1 = hub.handleConnect(u1.transport, {
      id: "user-1",
      username: "alice",
      name: "Alice",
      isBot: false,
      status: "online",
      customStatus: null,
    });
    const sBot = hub.handleConnect(bot.transport, null);

    await hub.handleMessage(s1, JSON.stringify({ op: GatewayOpcode.IDENTIFY }));
    await hub.handleMessage(
      sBot,
      JSON.stringify({
        op: GatewayOpcode.IDENTIFY,
        d: { token: "Bot valid-bot-token", intents: GatewayIntents.ALL },
      }),
    );

    // Not in same channel -> signal ignored
    await hub.handleMessage(
      s1,
      JSON.stringify({
        op: GatewayOpcode.VOICE_SIGNAL,
        d: { targetUserId: "bot-1", channelId: "voice-1", signal: { type: "offer", sdp: "v=0" } },
      }),
    );
    expect(bot.sent.some((m) => m.t === "VOICE_SIGNAL")).toBe(false);

    // Both join voice-1
    await hub.handleMessage(
      s1,
      JSON.stringify({
        op: GatewayOpcode.VOICE_STATE_UPDATE,
        d: { guildId: "guild-1", channelId: "voice-1" },
      }),
    );
    await hub.handleMessage(
      sBot,
      JSON.stringify({
        op: GatewayOpcode.VOICE_STATE_UPDATE,
        d: { guildId: "guild-1", channelId: "voice-1", selfMute: false, selfDeaf: true },
      }),
    );
    const botJoin = u1.sent
      .filter((m) => m.t === "VOICE_STATE_UPDATE")
      .find((m) => (m.d as { userId: string }).userId === "bot-1");
    expect((botJoin?.d as { selfMute: boolean; selfDeaf: boolean } | undefined)?.selfMute).toBe(
      false,
    );
    expect((botJoin?.d as { selfMute: boolean; selfDeaf: boolean } | undefined)?.selfDeaf).toBe(
      true,
    );

    // Signal relays directly to target
    await hub.handleMessage(
      s1,
      JSON.stringify({
        op: GatewayOpcode.VOICE_SIGNAL,
        d: { targetUserId: "bot-1", channelId: "voice-1", signal: { type: "offer", sdp: "v=0" } },
      }),
    );
    expect(bot.sent.some((m) => m.t === "VOICE_SIGNAL")).toBe(true);

    // Bot publishes VOICE_MEDIA_STATE
    await hub.handleMessage(
      sBot,
      JSON.stringify({
        op: GatewayOpcode.VOICE_MEDIA_STATE,
        d: {
          guildId: "guild-1",
          channelId: "voice-1",
          state: {
            guildId: "guild-1",
            channelId: "voice-1",
            botUserId: "bot-1",
            status: "playing",
            track: {
              id: "t1",
              title: "Lofi Beats",
              url: "https://example.com/lofi.mp3",
              source: "station",
              durationSec: null,
              requestedBy: { id: "user-1", name: "Alice", username: "alice" },
            },
            queue: [],
            startedAtMs: Date.now(),
            positionSec: 0,
            volume: 80,
            loopMode: "off",
            updatedAt: new Date().toISOString(),
          },
        },
      }),
    );
    expect(u1.sent.some((m) => m.t === "VOICE_MEDIA_STATE")).toBe(true);

    // Bot disconnect clears VOICE_MEDIA_STATE
    await hub.handleDisconnect(sBot);
    const cleared = u1.sent
      .filter((m) => m.t === "VOICE_MEDIA_STATE")
      .find((m) => (m.d as { state: unknown }).state === null);
    expect(cleared).toBeDefined();
  });

  it("serializes concurrent VOICE_STATE_UPDATE and VOICE_MEDIA_STATE on the same socket", async () => {
    const deps = createDeps();
    deps.canJoinVoiceChannel = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return { allowed: true, canSpeak: true, guildId: "guild-1" };
    });
    const hub = createGatewayHub(deps);
    activeHubs.push(hub);

    const u1 = createMockTransport();
    const bot = createMockTransport();
    const s1 = hub.handleConnect(u1.transport, {
      id: "user-1",
      username: "alice",
      name: "Alice",
      isBot: false,
      status: "online",
      customStatus: null,
    });
    const sBot = hub.handleConnect(bot.transport, null);

    await hub.handleMessage(s1, JSON.stringify({ op: GatewayOpcode.IDENTIFY }));
    await hub.handleMessage(
      sBot,
      JSON.stringify({
        op: GatewayOpcode.IDENTIFY,
        d: { token: "Bot valid-bot-token", intents: GatewayIntents.ALL },
      }),
    );

    await Promise.all([
      hub.handleMessage(
        sBot,
        JSON.stringify({
          op: GatewayOpcode.VOICE_STATE_UPDATE,
          d: { guildId: "guild-1", channelId: "voice-1", selfMute: false, selfDeaf: true },
        }),
      ),
      hub.handleMessage(
        sBot,
        JSON.stringify({
          op: GatewayOpcode.VOICE_MEDIA_STATE,
          d: {
            guildId: "guild-1",
            channelId: "voice-1",
            state: {
              guildId: "guild-1",
              channelId: "voice-1",
              botUserId: "bot-1",
              status: "playing",
              track: {
                id: "t1",
                title: "Lofi",
                url: "https://example.com/lofi.mp3",
                source: "station",
                durationSec: null,
                requestedBy: { id: "user-1", name: "Alice", username: "alice" },
              },
              queue: [],
              startedAtMs: Date.now(),
              positionSec: 0,
              volume: 80,
              loopMode: "off",
              updatedAt: new Date().toISOString(),
            },
          },
        }),
      ),
    ]);

    expect(u1.sent.some((m) => m.t === "VOICE_STATE_UPDATE")).toBe(true);
    expect(u1.sent.some((m) => m.t === "VOICE_MEDIA_STATE")).toBe(true);
  });
});
