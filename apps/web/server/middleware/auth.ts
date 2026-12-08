import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { auth } from "../auth";
import { hashToken } from "../common/crypto";
import { botApplications, db, user as userTable } from "../db";

export interface BotApplicationAuth {
  id: string;
  name: string;
  ownerId: string;
  botUserId: string;
  intents: number;
  publicBot: boolean;
}

export type AuthUser = typeof auth.$Infer.Session.user;
export type AuthSession = typeof auth.$Infer.Session.session;

export type AuthVariables = {
  user: AuthUser;
  session: AuthSession | null;
  botApplication: BotApplicationAuth | null;
};

export type OptionalAuthVariables = {
  user: AuthUser | null;
  session: AuthSession | null;
  botApplication: BotApplicationAuth | null;
};

export type UserRole = AuthUser["role"];

/** Resolve a `Bot <token>` authorization header against stored SHA-256 token hashes. */
export async function resolveBotAuth(authHeader: string | null | undefined): Promise<{
  user: AuthUser;
  botApplication: BotApplicationAuth;
} | null> {
  if (!authHeader || !/^Bot(\s|$)/i.test(authHeader)) {
    return null;
  }

  const token = authHeader.slice(3).trim();
  if (!token) {
    return null;
  }

  const tokenHash = hashToken(token);
  const rows = await db
    .select({
      bot: {
        id: botApplications.id,
        name: botApplications.name,
        ownerId: botApplications.ownerId,
        botUserId: botApplications.botUserId,
        intents: botApplications.intents,
        publicBot: botApplications.publicBot,
      },
      user: userTable,
    })
    .from(botApplications)
    .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
    .where(eq(botApplications.tokenHash, tokenHash))
    .limit(1);

  const match = rows[0];
  if (!match) {
    return null;
  }

  return {
    user: match.user as AuthUser,
    botApplication: match.bot,
  };
}

export const optionalAuth = createMiddleware<{ Variables: OptionalAuthVariables }>(
  async (c, next) => {
    const authHeader = c.req.header("authorization");
    if (authHeader && /^Bot(\s|$)/i.test(authHeader)) {
      const botAuth = await resolveBotAuth(authHeader);
      c.set("user", botAuth?.user ?? null);
      c.set("session", null);
      c.set("botApplication", botAuth?.botApplication ?? null);
      await next();
      return;
    }

    const session = await auth.api.getSession({
      headers: c.req.raw.headers,
    });

    c.set("user", session?.user ?? null);
    c.set("session", session?.session ?? null);
    c.set("botApplication", null);
    await next();
  },
);

export const requireAuth = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const authHeader = c.req.header("authorization");
  if (authHeader && /^Bot(\s|$)/i.test(authHeader)) {
    const botAuth = await resolveBotAuth(authHeader);
    if (!botAuth) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    c.set("user", botAuth.user);
    c.set("session", null);
    c.set("botApplication", botAuth.botApplication);
    await next();
    return;
  }

  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("user", session.user);
  c.set("session", session.session);
  c.set("botApplication", null);
  await next();
});

export const requireHumanAuth = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  if (user.isBot || c.get("botApplication") !== null) {
    return c.json({ error: "Bot accounts cannot access this endpoint" }, 403);
  }
  await next();
});

export const requireBotAuth = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const user = c.get("user");
  const botApplication = c.get("botApplication");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  if (!user.isBot || !botApplication) {
    return c.json({ error: "Bot token required" }, 403);
  }
  await next();
});

export function requireRole(...roles: UserRole[]) {
  return createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    const user = c.get("user");

    if (!user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    if (!roles.includes(user.role)) {
      return c.json({ error: "Forbidden" }, 403);
    }

    await next();
  });
}
