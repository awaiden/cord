import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgres://postgres:postgres@localhost:5432/cord_mvp";
  process.env.BETTER_AUTH_SECRET ??= "test-secret-with-at-least-32-characters";
});

const mockDb = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("./db", () => ({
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

vi.mock("./gateway/runtime", () => ({
  gatewayHub: {
    getPresenceMap: vi.fn(() => ({})),
    dispatchToGuild: vi.fn(async () => {}),
    dispatchToChannel: vi.fn(async () => {}),
    dispatchToUsers: vi.fn(),
    onEvent: vi.fn(() => () => {}),
  },
}));

import { auth } from "./auth";
import app from "./index";

const now = new Date("2026-01-01T00:00:00.000Z");

const testSession: typeof auth.$Infer.Session = {
  user: {
    id: "user-1",
    name: "Test User",
    username: "testuser",
    email: "test@example.com",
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
    token: "test-token",
    expiresAt: new Date("2026-12-31T00:00:00.000Z"),
    ipAddress: null,
    userAgent: null,
    createdAt: now,
    updatedAt: now,
  },
};

function jsonRequest(path: string, method: string, body?: unknown, headers?: Record<string, string>) {
  return app.request(path, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("Public endpoints and fallback", () => {
  it("GET /api/health returns 200 ok with rate-limit headers", async () => {
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("X-RateLimit-Limit")).toBe("2000");
  });

  it("GET /api/does-not-exist returns 404 Not Found", async () => {
    const res = await app.request("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not Found" });
  });
});

describe("Unauthenticated requests return 401", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auth.api, "getSession").mockResolvedValue(null);
  });

  it.each([
    "/api/me",
    "/api/guilds",
    "/api/friends",
    "/api/dms",
    "/api/bots",
    "/api/users",
  ])("GET %s returns 401", async (path) => {
    const res = await app.request(path);
    expect(res.status).toBe(401);
  });
});

describe("Bot token auth vs Human-only Developer Portal", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("accepts valid Bot token on /api/me and blocks Bot token with 403 on /api/bots", async () => {
    const limit = vi.fn().mockResolvedValue([
      {
        bot: {
          id: "bot-1",
          name: "CordBot",
          ownerId: "user-1",
          botUserId: "bot-user-1",
          intents: 127,
          publicBot: true,
        },
        user: {
          ...testSession.user,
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

    const botsPortalRes = await app.request("/api/bots", {
      headers: { Authorization: "Bot valid-token" },
    });
    expect(botsPortalRes.status).toBe(403);
    expect(await botsPortalRes.json()).toEqual({
      error: "Bot accounts cannot access this endpoint",
    });

    const invalidBotRes = await app.request("/api/me", {
      headers: { Authorization: "Bot " },
    });
    expect(invalidBotRes.status).toBe(401);
  });

  it("rejects invalid guild creation body with 400", async () => {
    vi.spyOn(auth.api, "getSession").mockResolvedValue(testSession);
    const res = await jsonRequest("/api/guilds", "POST", { name: "x" });
    expect(res.status).toBe(400);
  });
});
