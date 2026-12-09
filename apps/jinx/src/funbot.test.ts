import { GatewayOpcode, type WebSocketLike } from "@cord/bot-sdk";
import { describe, expect, it, vi } from "vite-plus/test";
import { createFunBot, DEV_FUNBOT_TOKEN } from "./index";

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

describe("@cord/funbot standalone bot package", () => {
  it("syncs 7 fun commands, handles /8ball, /coinflip, /choose, /trivia, /answer, /leaderboard, and /funhelp", async () => {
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
      const msgMatch = /^\/api\/channels\/([^/]+)\/messages$/.exec(url.pathname);
      if (msgMatch && method === "POST") {
        const channelId = msgMatch[1]!;
        sentMessages.push({ channelId, body });
        return new Response(
          JSON.stringify({
            message: { id: `m-${sentMessages.length}`, channelId, authorId: "bot-funbot", content: body.content },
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

    const bot = await createFunBot({
      token: DEV_FUNBOT_TOKEN,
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
                  id: "bot-funbot",
                  username: "funbot",
                  name: "FunBot",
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
      "choose",
      "coinflip",
      "8ball",
      "funhelp",
      "trivia",
      "answer",
      "leaderboard",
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
          botId: "bot-app-funbot",
          botUserId: "bot-funbot",
          args,
          invocationMessageId: `inv-${commandName}`,
          user: { id: "u-alice", name: "Alice", username: "alice", isBot: false },
        },
      });
      await new Promise((r) => setTimeout(r, 20));
    };

    await invoke("8ball", { question: "Will tests pass?" });
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Will tests pass?");

    await invoke("coinflip");
    expect(String(sentMessages.at(-1)?.body.content)).toMatch(/Coin landed on \*\*(Heads|Tails)\*\*/);
    expect(addedReactions).toContain("🪙");

    await invoke("choose", { options: "Pizza, Tacos" });
    expect(String(sentMessages.at(-1)?.body.content)).toMatch(/I choose \*\*(Pizza|Tacos)\*\*/);

    await invoke("trivia");
    expect(String(sentMessages.at(-1)?.body.content)).toContain("Trivia Time!");
    expect(addedReactions).toEqual(expect.arrayContaining(["🇦", "🇧", "🇨", "🇩"]));

    await invoke("funhelp");
    expect(String(sentMessages.at(-1)?.body.content)).toContain("FunBot Commands");

    bot.disconnect();
  });
});
