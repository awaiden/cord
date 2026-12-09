import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgres://postgres:postgres@localhost:5432/cord_mvp";
  process.env.BETTER_AUTH_SECRET ??= "test-secret-with-at-least-32-characters";
});

const mockBotsService = vi.hoisted(() => ({
  getSelf: vi.fn(),
  syncCommands: vi.fn(),
  listOwned: vi.fn(),
}));

const mockDb = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("./bots.service", () => ({
  botsService: mockBotsService,
}));

vi.mock("../../db", () => ({
  db: mockDb,
  user: {
    id: "user.id",
    name: "user.name",
    username: "user.username",
    email: "user.email",
    emailVerified: "user.email_verified",
    image: "user.image",
    role: "user.role",
    isBot: "user.is_bot",
    bio: "user.bio",
    status: "user.status",
    customStatus: "user.custom_status",
    createdAt: "user.created_at",
    updatedAt: "user.updated_at",
  },
  botApplications: {
    id: "bot_applications.id",
    name: "bot_applications.name",
    ownerId: "bot_applications.owner_id",
    botUserId: "bot_applications.bot_user_id",
    tokenHash: "bot_applications.token_hash",
    intents: "bot_applications.intents",
    publicBot: "bot_applications.public_bot",
  },
}));

vi.mock("../../gateway/runtime", () => ({
  gatewayHub: {
    getPresenceMap: vi.fn(() => ({})),
    dispatchToGuild: vi.fn(async () => {}),
    dispatchToChannel: vi.fn(async () => {}),
    dispatchToUsers: vi.fn(),
    onEvent: vi.fn(() => () => {}),
  },
}));

import { auth } from "../../auth";
import app from "../../index";

const now = new Date("2026-01-01T00:00:00.000Z");

const humanSession: typeof auth.$Infer.Session = {
  user: {
    id: "user-1",
    name: "Alice",
    username: "alice",
    email: "alice@cord.local",
    emailVerified: true,
    image: null,
    role: "user",
    isBot: false,
    bio: null,
    status: "online",
    customStatus: null,
    twoFactorEnabled: false,
    createdAt: now,
    updatedAt: now,
  },
  session: {
    id: "session-1",
    userId: "user-1",
    token: "sess-token",
    expiresAt: new Date("2026-12-31T00:00:00.000Z"),
    ipAddress: null,
    userAgent: null,
    createdAt: now,
    updatedAt: now,
  },
};

function mockValidBotToken() {
  const limit = vi.fn().mockResolvedValue([
    {
      bot: {
        id: "bot-app-1",
        name: "CordBot",
        ownerId: "user-1",
        botUserId: "bot-user-1",
        intents: 127,
        publicBot: true,
      },
      user: {
        ...humanSession.user,
        id: "bot-user-1",
        name: "CordBot",
        username: "cordbot",
        isBot: true,
      },
    },
  ]);
  const where = vi.fn().mockReturnValue({ limit });
  const innerJoin = vi.fn().mockReturnValue({ where });
  const from = vi.fn().mockReturnValue({ innerJoin });
  mockDb.select.mockReturnValue({ from });
}

describe("Bot self-management endpoints (/api/bots/@me)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("allows Bot token to GET /api/bots/@me and PUT /api/bots/@me/commands", async () => {
    mockValidBotToken();
    mockBotsService.getSelf.mockResolvedValue({
      id: "bot-app-1",
      name: "CordBot",
      botUserId: "bot-user-1",
      intents: 127,
      commands: [],
    });

    const selfRes = await app.request("/api/bots/@me", {
      headers: { Authorization: "Bot valid-bot-token" },
    });
    expect(selfRes.status).toBe(200);
    expect(await selfRes.json()).toEqual({
      bot: {
        id: "bot-app-1",
        name: "CordBot",
        botUserId: "bot-user-1",
        intents: 127,
        commands: [],
      },
    });
    expect(mockBotsService.getSelf).toHaveBeenCalledWith("bot-app-1");

    mockBotsService.syncCommands.mockResolvedValue([
      {
        id: "cmd-1",
        botApplicationId: "bot-app-1",
        guildId: null,
        name: "ping",
        description: "Health check",
        optionsSchema: [],
      },
    ]);

    const syncRes = await app.request("/api/bots/@me/commands", {
      method: "PUT",
      headers: {
        Authorization: "Bot valid-bot-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        commands: [{ name: "ping", description: "Health check", options: [] }],
      }),
    });
    expect(syncRes.status).toBe(200);
    const syncBody = (await syncRes.json()) as { commands: Array<{ name: string }> };
    expect(syncBody.commands).toHaveLength(1);
    expect(syncBody.commands[0]?.name).toBe("ping");
    expect(mockBotsService.syncCommands).toHaveBeenCalledWith("bot-app-1", {
      commands: [{ name: "ping", description: "Health check", options: [] }],
    });
  });

  it("rejects human session cookies on /api/bots/@me with 403", async () => {
    vi.spyOn(auth.api, "getSession").mockResolvedValue(humanSession);
    const res = await app.request("/api/bots/@me");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Bot token required" });
  });
});
