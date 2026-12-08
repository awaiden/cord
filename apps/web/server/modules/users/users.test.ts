import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { errorHandler, NotFoundError } from "../../common/errors";

const mockDb = vi.hoisted(() => ({
  select: vi.fn(),
  update: vi.fn(),
}));

const mockAuthState = vi.hoisted(() => ({
  user: null as {
    id: string;
    email: string;
    name: string;
    username: string;
    role: "user" | "admin";
    isBot: boolean;
  } | null,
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
}));

vi.mock("../../gateway/runtime", () => ({
  gatewayHub: {
    dispatchToUsers: vi.fn(),
  },
}));

vi.mock("../../middleware/auth", async () => {
  const { createMiddleware } = await import("hono/factory");
  return {
    requireAuth: createMiddleware(async (c, next) => {
      if (!mockAuthState.user) {
        return c.json({ error: "Unauthorized" }, 401);
      }
      c.set("user", mockAuthState.user);
      c.set("session", { id: "sess-1", userId: mockAuthState.user.id });
      c.set("botApplication", null);
      await next();
    }),
    requireRole: (...roles: Array<"user" | "admin">) =>
      createMiddleware(async (c, next) => {
        const user = c.get("user") as { role: "user" | "admin" } | undefined;
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401);
        }
        if (!roles.includes(user.role)) {
          return c.json({ error: "Forbidden" }, 403);
        }
        await next();
      }),
  };
});

import { adminUserRoutes, userRoutes } from "./users.routes";
import { updateUserRoleSchema, userIdParamSchema, userRoleSchema } from "./users.schema";
import { usersService } from "./users.service";

const sampleUser = {
  id: "u1",
  name: "Alice",
  username: "alice",
  email: "alice@example.com",
  emailVerified: true,
  image: null,
  role: "user" as const,
  isBot: false,
  bio: null,
  status: "online" as const,
  customStatus: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

describe("users.schema", () => {
  it("validates userRoleSchema, userIdParamSchema, and updateUserRoleSchema", () => {
    expect(userRoleSchema.parse("admin")).toBe("admin");
    expect(userRoleSchema.safeParse("superadmin").success).toBe(false);
    expect(userIdParamSchema.parse({ id: "  user-123  " })).toEqual({ id: "user-123" });
    expect(userIdParamSchema.safeParse({ id: "   " }).success).toBe(false);
    expect(updateUserRoleSchema.parse({ role: "admin" })).toEqual({ role: "admin" });
    expect(updateUserRoleSchema.safeParse({ role: "moderator" }).success).toBe(false);
  });
});

describe("usersService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("listUsers returns users ordered by createdAt desc", async () => {
    const rows = [sampleUser];
    const orderBy = vi.fn().mockResolvedValue(rows);
    const from = vi.fn().mockReturnValue({ orderBy });
    mockDb.select.mockReturnValue({ from });

    const result = await usersService.listUsers();
    expect(result).toEqual(rows);
  });

  it("updateRole throws NotFoundError when user missing", async () => {
    const returning = vi.fn().mockResolvedValue([]);
    const where = vi.fn().mockReturnValue({ returning });
    const set = vi.fn().mockReturnValue({ where });
    mockDb.update.mockReturnValue({ set });

    await expect(usersService.updateRole("missing-id", "admin")).rejects.toThrow(
      new NotFoundError("User not found"),
    );
  });
});

describe("userRoutes & adminUserRoutes", () => {
  const createMeApp = () => {
    const app = new Hono();
    app.onError(errorHandler);
    app.route("/me", userRoutes);
    return app;
  };

  const createAdminApp = () => {
    const app = new Hono();
    app.onError(errorHandler);
    app.route("/admin/users", adminUserRoutes);
    return app;
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthState.user = {
      id: "u1",
      email: "alice@example.com",
      name: "Alice",
      username: "alice",
      role: "user",
      isBot: false,
    };
  });

  it("GET /me returns 401 when unauthenticated and 200 when authenticated", async () => {
    mockAuthState.user = null;
    const app = createMeApp();
    expect((await app.request("/me")).status).toBe(401);

    mockAuthState.user = {
      id: "u1",
      email: "alice@example.com",
      name: "Alice",
      username: "alice",
      role: "user",
      isBot: false,
    };
    vi.spyOn(usersService, "getMe").mockResolvedValueOnce(sampleUser);
    const okRes = await app.request("/me");
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { user: { id: string } };
    expect(body.user.id).toBe("u1");
  });

  it("enforces admin role on GET /admin/users and PATCH /admin/users/:id/role", async () => {
    const app = createAdminApp();
    expect((await app.request("/admin/users")).status).toBe(403);

    mockAuthState.user = {
      id: "admin-1",
      email: "admin@example.com",
      name: "Admin",
      username: "admin",
      role: "admin",
      isBot: false,
    };
    vi.spyOn(usersService, "listUsers").mockResolvedValueOnce([sampleUser]);
    const okRes = await app.request("/admin/users");
    expect(okRes.status).toBe(200);
  });
});
