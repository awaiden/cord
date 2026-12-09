import { GatewayOpcode, type WebSocketLike } from "@cord/bot-sdk";
import { describe, expect, it, vi } from "vite-plus/test";
import { createEventBot, DEV_EVENTBOT_TOKEN } from "./index";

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

describe("@cord/eventbot standalone bot package", () => {
  it("syncs 5 event commands, handles /events, /schedule, /countdown, /remind, /eventhelp, and GUILD_EVENT_CREATE", async () => {
    let wsInstance: FakeWebSocket | null = null;
    const sentMessages: Array<{ channelId: string; body: Record<string, unknown> }> = [];
    const createdEvents: Array<Record<string, unknown>> = [];
    let syncedCommands: Array<{ name: string }> = [];

    const futureStart = new Date(Date.now() + 90 * 60_000).toISOString();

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
            guild: { id: "g-1", name: "Cord HQ", systemChannelId: "ch-welcome" },
            roles: [],
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/api/guilds/g-1/events" && method === "GET") {
        return new Response(
          JSON.stringify({
            events: [
              {
                id: "ev-1",
                guildId: "g-1",
                name: "Weekly Townhall",
                location: "#general",
                startsAt: futureStart,
                status: "scheduled",
                rsvpCount: 4,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/api/guilds/g-1/events" && method === "POST") {
        createdEvents.push(body);
        return new Response(
          JSON.stringify({
            event: {
              id: "ev-2",
              guildId: "g-1",
              name: body.name,
              location: body.location ?? null,
              startsAt: body.startsAt,
              status: "scheduled",
              rsvpCount: 0,
            },
          }),
          { status: 201 },
        );
      }
      const msgMatch = /^\/api\/channels\/([^/]+)\/messages$/.exec(url.pathname);
      if (msgMatch && method === "POST") {
        const channelId = msgMatch[1]!;
        sentMessages.push({ channelId, body });
        return new Response(
          JSON.stringify({
            message: { id: `m-${sentMessages.length}`, channelId, authorId: "bot-eventbot", content: body.content },
          }),
          { status: 201 },
        );
      }

      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const bot = await createEventBot({
      token: DEV_EVENTBOT_TOKEN,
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
                  id: "bot-eventbot",
                  username: "eventbot",
                  name: "EventBot",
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
      "countdown",
      "eventhelp",
      "events",
      "remind",
      "schedule",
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
          botId: "bot-app-eventbot",
          botUserId: "bot-eventbot",
          args,
          invocationMessageId: `inv-${commandName}`,
          user: { id: "u-alice", name: "Alice", username: "alice", isBot: false },
        },
      });
      await new Promise((r) => setTimeout(r, 20));
    };

    await invoke("events");
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Weekly Townhall");

    await invoke("schedule", { name: "Game Night", in_minutes: "30", location: "#general" });
    expect(createdEvents).toHaveLength(1);
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Scheduled **Game Night**");

    await invoke("countdown", { name: "Townhall" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Weekly Townhall");

    await invoke("remind", { minutes: "0.001", message: "Check build" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Got it @alice");
    await new Promise((r) => setTimeout(r, 80));
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Reminder for **@alice**: Check build");

    await invoke("eventhelp");
    expect(String(sentMessages.at(-1)?.body.content)).toContain("EventBot Commands");

    ws.serverSend({
      op: GatewayOpcode.DISPATCH,
      t: "GUILD_EVENT_CREATE",
      s: seq++,
      d: {
        guildId: "g-1",
        event: {
          id: "ev-3",
          guildId: "g-1",
          name: "Launch Party",
          location: "#general",
          startsAt: futureStart,
          status: "scheduled",
        },
      },
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(sentMessages.some((m) => m.channelId === "ch-welcome" && String(m.body.content).includes("Launch Party"))).toBe(true);

    bot.disconnect();
  });
});
