import { randomBytes } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import {
  DEFAULT_EVERYONE_PERMISSIONS,
  hasPermission,
  PermissionFlags,
} from "@cord/shared/permissions";
import { hashToken } from "../../common/crypto";
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from "../../common/errors";
import {
  botApplications,
  db,
  guildMembers,
  guilds,
  oauthAccessTokens,
  oauthAuthorizationCodes,
  user as userTable,
} from "../../db";
import { botsService } from "../bots/bots.service";
import { permissionsService } from "../permissions/permissions.service";

const VALID_SCOPES = new Set(["identify", "guilds", "bot"]);
const CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function parseScopes(rawScope: string): string[] {
  const parts = rawScope
    .split(/[\s,+]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const unique = Array.from(new Set(parts)).filter((s) => VALID_SCOPES.has(s));
  if (unique.length === 0) {
    throw new BadRequestError("At least one valid scope (identify, guilds, bot) is required");
  }
  return unique;
}

async function getBotWithRedirectCheck(clientId: string, redirectUri: string) {
  const [bot] = await db
    .select({
      id: botApplications.id,
      name: botApplications.name,
      description: botApplications.description,
      ownerId: botApplications.ownerId,
      botUserId: botApplications.botUserId,
      publicBot: botApplications.publicBot,
      redirectUris: botApplications.redirectUris,
      oauthClientSecretHash: botApplications.oauthClientSecretHash,
      botUser: {
        id: userTable.id,
        name: userTable.name,
        username: userTable.username,
        image: userTable.image,
        isBot: userTable.isBot,
      },
    })
    .from(botApplications)
    .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
    .where(eq(botApplications.id, clientId))
    .limit(1);

  if (!bot) {
    throw new NotFoundError("Unknown OAuth2 client_id");
  }

  const allowed = Array.isArray(bot.redirectUris) ? bot.redirectUris : [];
  if (!allowed.includes(redirectUri)) {
    throw new BadRequestError("redirect_uri is not registered for this application");
  }

  return bot;
}

export const oauth2Service = {
  async getAuthorizeInfo(
    userId: string,
    query: {
      client_id: string;
      redirect_uri: string;
      scope: string;
      state?: string;
      guild_id?: string;
      permissions?: string;
    },
  ) {
    const bot = await getBotWithRedirectCheck(query.client_id, query.redirect_uri);
    const scopes = parseScopes(query.scope);
    const userGuilds = await this.getOAuthUserGuilds(userId, bot.botUserId);

    return {
      bot: {
        id: bot.id,
        name: bot.name,
        description: bot.description,
        botUserId: bot.botUserId,
        publicBot: bot.publicBot,
        botUser: bot.botUser,
      },
      scopes,
      redirectUri: query.redirect_uri,
      state: query.state ?? null,
      requestedGuildId: query.guild_id ?? null,
      requestedPermissions: query.permissions ?? DEFAULT_EVERYONE_PERMISSIONS.toString(),
      guilds: userGuilds.filter((g) => g.canManage),
    };
  },

  async approveAuthorize(
    userId: string,
    input: {
      client_id: string;
      redirect_uri: string;
      scope: string;
      state?: string;
      guild_id?: string;
      permissions: string;
    },
  ) {
    const bot = await getBotWithRedirectCheck(input.client_id, input.redirect_uri);
    const scopes = parseScopes(input.scope);

    if (scopes.includes("bot")) {
      if (!input.guild_id) {
        throw new BadRequestError("Please select a server to add this bot to");
      }
      await botsService.installToGuild(bot.id, userId, input.guild_id, input.permissions);
    }

    const code = `cord_code_${randomBytes(24).toString("hex")}`;
    await db.insert(oauthAuthorizationCodes).values({
      code,
      clientId: bot.id,
      userId,
      redirectUri: input.redirect_uri,
      scope: scopes.join(" "),
      guildId: input.guild_id ?? null,
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    });

    const redirectUrl = new URL(input.redirect_uri);
    redirectUrl.searchParams.set("code", code);
    if (input.state) {
      redirectUrl.searchParams.set("state", input.state);
    }
    if (input.guild_id) {
      redirectUrl.searchParams.set("guild_id", input.guild_id);
    }

    return { redirectUrl: redirectUrl.toString() };
  },

  async exchangeCode(input: {
    code: string;
    client_id: string;
    client_secret: string;
    redirect_uri: string;
  }) {
    const [bot] = await db
      .select({
        id: botApplications.id,
        oauthClientSecretHash: botApplications.oauthClientSecretHash,
      })
      .from(botApplications)
      .where(eq(botApplications.id, input.client_id))
      .limit(1);

    if (!bot || !bot.oauthClientSecretHash) {
      throw new UnauthorizedError("Invalid client credentials");
    }

    if (hashToken(input.client_secret) !== bot.oauthClientSecretHash) {
      throw new UnauthorizedError("Invalid client_secret");
    }

    const [authCode] = await db
      .select()
      .from(oauthAuthorizationCodes)
      .where(eq(oauthAuthorizationCodes.code, input.code))
      .limit(1);

    if (!authCode || authCode.clientId !== bot.id || authCode.redirectUri !== input.redirect_uri) {
      throw new BadRequestError("Invalid authorization code");
    }

    await db
      .delete(oauthAuthorizationCodes)
      .where(eq(oauthAuthorizationCodes.code, authCode.code));

    if (authCode.expiresAt.getTime() < Date.now()) {
      throw new BadRequestError("Authorization code has expired");
    }

    const rawToken = `cord_oa_${randomBytes(32).toString("hex")}`;
    const tokenHash = hashToken(rawToken);

    await db.insert(oauthAccessTokens).values({
      tokenHash,
      clientId: bot.id,
      userId: authCode.userId,
      scope: authCode.scope,
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
    });

    return {
      access_token: rawToken,
      token_type: "Bearer",
      expires_in: Math.floor(TOKEN_TTL_MS / 1000),
      scope: authCode.scope,
    };
  },

  async authenticateBearerToken(authHeader: string | undefined, requiredScope: string) {
    if (!authHeader || !/^Bearer\s+/i.test(authHeader)) {
      throw new UnauthorizedError("Missing OAuth2 Bearer token");
    }

    const rawToken = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!rawToken) {
      throw new UnauthorizedError("Invalid OAuth2 Bearer token");
    }

    const [record] = await db
      .select({
        userId: oauthAccessTokens.userId,
        clientId: oauthAccessTokens.clientId,
        scope: oauthAccessTokens.scope,
        expiresAt: oauthAccessTokens.expiresAt,
        botUserId: botApplications.botUserId,
      })
      .from(oauthAccessTokens)
      .innerJoin(botApplications, eq(oauthAccessTokens.clientId, botApplications.id))
      .where(eq(oauthAccessTokens.tokenHash, hashToken(rawToken)))
      .limit(1);

    if (!record || record.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedError("OAuth2 token is invalid or expired");
    }

    const scopes = record.scope.split(/\s+/);
    if (!scopes.includes(requiredScope)) {
      throw new ForbiddenError(`OAuth2 token is missing required scope "${requiredScope}"`);
    }

    return record;
  },

  async getOAuthUser(userId: string) {
    const [u] = await db
      .select({
        id: userTable.id,
        name: userTable.name,
        username: userTable.username,
        image: userTable.image,
        isBot: userTable.isBot,
      })
      .from(userTable)
      .where(eq(userTable.id, userId))
      .limit(1);

    if (!u) {
      throw new NotFoundError("User not found");
    }
    return u;
  },

  async getOAuthUserGuilds(userId: string, botUserId: string) {
    const memberships = await db
      .select({
        id: guilds.id,
        name: guilds.name,
        description: guilds.description,
        iconUrl: guilds.iconUrl,
        ownerId: guilds.ownerId,
      })
      .from(guildMembers)
      .innerJoin(guilds, eq(guildMembers.guildId, guilds.id))
      .where(eq(guildMembers.userId, userId));

    if (memberships.length === 0) {
      return [];
    }

    const botMemberships = await db
      .select({ guildId: guildMembers.guildId })
      .from(guildMembers)
      .where(
        inArray(
          guildMembers.guildId,
          memberships.map((g) => g.id),
        ),
      );

    // Filter botMemberships to actual botUserId
    const installedSet = new Set<string>();
    if (botMemberships.length > 0) {
      const exactBotRows = await db
        .select({ guildId: guildMembers.guildId })
        .from(guildMembers)
        .where(eq(guildMembers.userId, botUserId));
      for (const row of exactBotRows) {
        installedSet.add(row.guildId);
      }
    }

    const results = await Promise.all(
      memberships.map(async (g) => {
        const ctx = await permissionsService.getMemberContext(g.id, userId);
        const perms = ctx.basePermissions;
        const canManage =
          g.ownerId === userId ||
          hasPermission(perms, PermissionFlags.ADMINISTRATOR) ||
          hasPermission(perms, PermissionFlags.MANAGE_GUILD);
        return {
          ...g,
          permissions: perms.toString(),
          canManage,
          botInstalled: installedSet.has(g.id),
        };
      }),
    );

    return results;
  },
};
