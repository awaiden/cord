import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { GatewayIntents, type SlashCommandInteraction } from "@cord/shared/gateway";
import { generateBotToken, generateId } from "@cord/shared/id";
import { hasPermission, PermissionFlags } from "@cord/shared/permissions";
import { hashToken } from "../../common/crypto";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import {
  botApplications,
  botCommands,
  botGuildConfigs,
  channels,
  db,
  guildMembers,
  memberRoles,
  roles,
  user as userTable,
} from "../../db";
import { gatewayHub } from "../../gateway/runtime";
import { hydrateMessages } from "../messages/messages.service";
import { messages } from "../../db";
import { permissionsService } from "../permissions/permissions.service";

export const botsService = {
  async getSelf(botId: string) {
    const [bot] = await db
      .select({
        id: botApplications.id,
        name: botApplications.name,
        description: botApplications.description,
        ownerId: botApplications.ownerId,
        botUserId: botApplications.botUserId,
        intents: botApplications.intents,
        publicBot: botApplications.publicBot,
        botUser: {
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
          isBot: userTable.isBot,
        },
      })
      .from(botApplications)
      .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
      .where(eq(botApplications.id, botId))
      .limit(1);

    if (!bot) {
      throw new NotFoundError("Bot application not found");
    }

    const commands = await db
      .select()
      .from(botCommands)
      .where(eq(botCommands.botApplicationId, botId))
      .orderBy(asc(botCommands.name));

    return {
      ...bot,
      commands,
    };
  },

  async syncCommands(
    botId: string,
    input: {
      guildId?: string | null;
      commands: Array<{
        name: string;
        description: string;
        options: Array<{ name: string; description: string; required: boolean }>;
      }>;
    },
  ) {
    const seen = new Set<string>();
    for (const cmd of input.commands) {
      if (seen.has(cmd.name)) {
        throw new BadRequestError(`Duplicate command name "/${cmd.name}" in sync payload`);
      }
      seen.add(cmd.name);
    }

    const targetGuildId = input.guildId ?? null;
    const scopeCondition = targetGuildId
      ? and(eq(botCommands.botApplicationId, botId), eq(botCommands.guildId, targetGuildId))
      : and(eq(botCommands.botApplicationId, botId), isNull(botCommands.guildId));

    const synced = await db.transaction(async (tx) => {
      await tx.delete(botCommands).where(scopeCondition);

      if (input.commands.length === 0) {
        return [];
      }

      const inserted = await tx
        .insert(botCommands)
        .values(
          input.commands.map((cmd) => ({
            id: generateId(),
            botApplicationId: botId,
            guildId: targetGuildId,
            name: cmd.name,
            description: cmd.description,
            optionsSchema: cmd.options,
          })),
        )
        .returning();

      return inserted.sort((a, b) => a.name.localeCompare(b.name));
    });

    const [bot] = await db
      .select({
        botUserId: botApplications.botUserId,
        ownerId: botApplications.ownerId,
      })
      .from(botApplications)
      .where(eq(botApplications.id, botId))
      .limit(1);

    if (bot) {
      const payload = {
        botId,
        guildId: targetGuildId,
        commands: synced,
      };
      const guildIds = targetGuildId
        ? [targetGuildId]
        : (
            await db
              .select({ guildId: guildMembers.guildId })
              .from(guildMembers)
              .where(eq(guildMembers.userId, bot.botUserId))
          ).map((m) => m.guildId);

      for (const gId of guildIds) {
        await gatewayHub.dispatchToGuild(
          gId,
          "BOT_COMMANDS_UPDATE",
          payload,
          GatewayIntents.GUILDS,
        );
      }
      gatewayHub.dispatchToUsers([bot.ownerId], "BOT_COMMANDS_UPDATE", payload);
    }

    return synced;
  },

  async listOwned(ownerId: string) {
    const bots = await db
      .select({
        id: botApplications.id,
        name: botApplications.name,
        description: botApplications.description,
        ownerId: botApplications.ownerId,
        botUserId: botApplications.botUserId,
        tokenPrefix: botApplications.tokenPrefix,
        intents: botApplications.intents,
        publicBot: botApplications.publicBot,
        redirectUris: botApplications.redirectUris,
        dashboardUrl: botApplications.dashboardUrl,
        oauthClientSecretPrefix: botApplications.oauthClientSecretPrefix,
        createdAt: botApplications.createdAt,
        botUser: {
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
          isBot: userTable.isBot,
        },
      })
      .from(botApplications)
      .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
      .where(eq(botApplications.ownerId, ownerId))
      .orderBy(asc(botApplications.createdAt));

    if (bots.length === 0) return [];

    const commands = await db
      .select()
      .from(botCommands)
      .where(
        inArray(
          botCommands.botApplicationId,
          bots.map((b) => b.id),
        ),
      )
      .orderBy(asc(botCommands.name));

    const cmdMap = new Map<string, Array<typeof botCommands.$inferSelect>>();
    for (const cmd of commands) {
      const list = cmdMap.get(cmd.botApplicationId) ?? [];
      list.push(cmd);
      cmdMap.set(cmd.botApplicationId, list);
    }

    return bots.map((b) => ({
      ...b,
      commands: cmdMap.get(b.id) ?? [],
    }));
  },

  async listDirectory(userId: string) {
    const bots = await db
      .select({
        id: botApplications.id,
        name: botApplications.name,
        description: botApplications.description,
        ownerId: botApplications.ownerId,
        botUserId: botApplications.botUserId,
        intents: botApplications.intents,
        publicBot: botApplications.publicBot,
        dashboardUrl: botApplications.dashboardUrl,
        createdAt: botApplications.createdAt,
        botUser: {
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
          isBot: userTable.isBot,
        },
      })
      .from(botApplications)
      .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
      .where(or(eq(botApplications.publicBot, true), eq(botApplications.ownerId, userId)))
      .orderBy(asc(botApplications.createdAt));

    return bots;
  },

  async create(
    ownerId: string,
    input: {
      name: string;
      username?: string;
      description?: string;
      intents: number;
      publicBot: boolean;
    },
  ) {
    const baseHandle =
      input.username ??
      input.name
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 22);

    const handle = `${baseHandle || "bot"}_${Math.floor(100 + Math.random() * 900)}`;

    const [taken] = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(userTable.username, handle))
      .limit(1);
    if (taken) {
      throw new BadRequestError("Bot username is already taken");
    }

    const botUserId = generateId();
    const botId = generateId();
    const rawToken = generateBotToken();
    const tokenHash = hashToken(rawToken);
    const tokenPrefix = rawToken.slice(0, 12);

    const created = await db.transaction(async (tx) => {
      const [botUser] = await tx
        .insert(userTable)
        .values({
          id: botUserId,
          name: input.name,
          username: handle,
          email: `${handle}.${botUserId.slice(-6)}@bot.cord.local`,
          emailVerified: true,
          role: "user",
          isBot: true,
          bio: input.description ?? null,
          status: "online",
        })
        .returning({
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
          isBot: userTable.isBot,
        });

      const [app] = await tx
        .insert(botApplications)
        .values({
          id: botId,
          name: input.name,
          description: input.description ?? null,
          ownerId,
          botUserId,
          tokenHash,
          tokenPrefix,
          intents: input.intents,
          publicBot: input.publicBot,
        })
        .returning({
          id: botApplications.id,
          name: botApplications.name,
          description: botApplications.description,
          ownerId: botApplications.ownerId,
          botUserId: botApplications.botUserId,
          tokenPrefix: botApplications.tokenPrefix,
          intents: botApplications.intents,
          publicBot: botApplications.publicBot,
          redirectUris: botApplications.redirectUris,
          dashboardUrl: botApplications.dashboardUrl,
          oauthClientSecretPrefix: botApplications.oauthClientSecretPrefix,
          createdAt: botApplications.createdAt,
        });

      return { ...app!, botUser: botUser!, commands: [] };
    });

    return { bot: created, token: rawToken };
  },

  async update(
    botId: string,
    ownerId: string,
    input: {
      name?: string;
      description?: string | null;
      intents?: number;
      publicBot?: boolean;
      redirectUris?: string[];
      dashboardUrl?: string | null;
    },
  ) {
    const [bot] = await db
      .select()
      .from(botApplications)
      .where(eq(botApplications.id, botId))
      .limit(1);

    if (!bot) {
      throw new NotFoundError("Bot application not found");
    }
    if (bot.ownerId !== ownerId) {
      throw new ForbiddenError("Only the bot owner can update this bot");
    }

    const updated = await db.transaction(async (tx) => {
      const [app] = await tx
        .update(botApplications)
        .set(input)
        .where(eq(botApplications.id, botId))
        .returning({
          id: botApplications.id,
          name: botApplications.name,
          description: botApplications.description,
          ownerId: botApplications.ownerId,
          botUserId: botApplications.botUserId,
          tokenPrefix: botApplications.tokenPrefix,
          intents: botApplications.intents,
          publicBot: botApplications.publicBot,
          redirectUris: botApplications.redirectUris,
          dashboardUrl: botApplications.dashboardUrl,
          oauthClientSecretPrefix: botApplications.oauthClientSecretPrefix,
          createdAt: botApplications.createdAt,
        });

      if (input.name !== undefined || input.description !== undefined) {
        await tx
          .update(userTable)
          .set({
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined ? { bio: input.description } : {}),
          })
          .where(eq(userTable.id, bot.botUserId));
      }
      return app;
    });

    return updated;
  },

  async resetToken(botId: string, ownerId: string) {
    const [bot] = await db
      .select()
      .from(botApplications)
      .where(eq(botApplications.id, botId))
      .limit(1);
    if (!bot) {
      throw new NotFoundError("Bot application not found");
    }
    if (bot.ownerId !== ownerId) {
      throw new ForbiddenError("Only the bot owner can reset its token");
    }

    const rawToken = generateBotToken();
    const tokenHash = hashToken(rawToken);
    const tokenPrefix = rawToken.slice(0, 12);

    await db
      .update(botApplications)
      .set({ tokenHash, tokenPrefix })
      .where(eq(botApplications.id, botId));

    return { token: rawToken, tokenPrefix };
  },

  async resetClientSecret(botId: string, ownerId: string) {
    const [bot] = await db
      .select()
      .from(botApplications)
      .where(eq(botApplications.id, botId))
      .limit(1);
    if (!bot) {
      throw new NotFoundError("Bot application not found");
    }
    if (bot.ownerId !== ownerId) {
      throw new ForbiddenError("Only the bot owner can reset its client secret");
    }

    const rawSecret = `cord_sec_${generateBotToken()}`;
    const oauthClientSecretHash = hashToken(rawSecret);
    const oauthClientSecretPrefix = rawSecret.slice(0, 12);

    await db
      .update(botApplications)
      .set({ oauthClientSecretHash, oauthClientSecretPrefix })
      .where(eq(botApplications.id, botId));

    return { clientSecret: rawSecret, oauthClientSecretPrefix };
  },

  async getGuildConfig(botId: string, guildId: string) {
    const [row] = await db
      .select({ config: botGuildConfigs.config })
      .from(botGuildConfigs)
      .where(
        and(eq(botGuildConfigs.botApplicationId, botId), eq(botGuildConfigs.guildId, guildId)),
      )
      .limit(1);

    return row?.config ?? {};
  },

  async setGuildConfig(botId: string, guildId: string, config: Record<string, unknown>) {
    await db
      .insert(botGuildConfigs)
      .values({
        botApplicationId: botId,
        guildId,
        config,
      })
      .onConflictDoUpdate({
        target: [botGuildConfigs.botApplicationId, botGuildConfigs.guildId],
        set: { config, updatedAt: new Date() },
      });

    return config;
  },

  async remove(botId: string, ownerId: string) {
    const [bot] = await db
      .select()
      .from(botApplications)
      .where(eq(botApplications.id, botId))
      .limit(1);
    if (!bot) {
      throw new NotFoundError("Bot application not found");
    }
    if (bot.ownerId !== ownerId) {
      throw new ForbiddenError("Only the bot owner can delete this bot");
    }

    await db.transaction(async (tx) => {
      await tx.delete(roles).where(eq(roles.managedBotId, botId));
      await tx.delete(userTable).where(eq(userTable.id, bot.botUserId));
    });
  },

  async installToGuild(botId: string, actorId: string, guildId: string, permissions: string) {
    const actorCtx = await permissionsService.getMemberContext(guildId, actorId);
    const canInstall =
      hasPermission(actorCtx.basePermissions, PermissionFlags.MANAGE_GUILD) ||
      hasPermission(actorCtx.basePermissions, PermissionFlags.MANAGE_BOTS);
    if (!canInstall) {
      throw new ForbiddenError("Requires Manage Server or Manage Bots permission");
    }

    const [bot] = await db
      .select()
      .from(botApplications)
      .where(eq(botApplications.id, botId))
      .limit(1);
    if (!bot) {
      throw new NotFoundError("Bot application not found");
    }
    if (!bot.publicBot && bot.ownerId !== actorId) {
      throw new ForbiddenError("This bot is private and cannot be added by other users");
    }

    const [existingMember] = await db
      .select()
      .from(guildMembers)
      .where(and(eq(guildMembers.guildId, guildId), eq(guildMembers.userId, bot.botUserId)))
      .limit(1);

    const [botUser] = await db
      .select({
        id: userTable.id,
        name: userTable.name,
        username: userTable.username,
        isBot: userTable.isBot,
        image: userTable.image,
        status: userTable.status,
      })
      .from(userTable)
      .where(eq(userTable.id, bot.botUserId))
      .limit(1);

    const existingManagedRole = actorCtx.allGuildRoles.find((r) => r.managedBotId === botId);
    const maxPos = actorCtx.allGuildRoles.reduce((acc, r) => Math.max(acc, r.position), 0);

    await db.transaction(async (tx) => {
      if (!existingMember) {
        await tx.insert(guildMembers).values({
          guildId,
          userId: bot.botUserId,
        });
      }

      if (existingManagedRole) {
        await tx
          .update(roles)
          .set({ permissions })
          .where(eq(roles.id, existingManagedRole.id));
      } else {
        const roleId = generateId();
        await tx.insert(roles).values({
          id: roleId,
          guildId,
          name: bot.name,
          color: "#5865f2",
          position: maxPos + 1,
          permissions,
          hoist: false,
          mentionable: true,
          isEveryone: false,
          managedBotId: bot.id,
        });
        await tx.insert(memberRoles).values({
          guildId,
          userId: bot.botUserId,
          roleId,
        });
      }
    });

    if (!existingMember) {
      await gatewayHub.dispatchToGuild(
        guildId,
        "GUILD_MEMBER_ADD",
        { guildId, userId: bot.botUserId, user: botUser },
        GatewayIntents.GUILD_MEMBERS,
      );
    }

    return { ok: true, botId: bot.id, guildId };
  },

  async listGuildBotsAndCommands(guildId: string, userId: string) {
    await permissionsService.getMemberContext(guildId, userId);

    const members = await db
      .select({ userId: guildMembers.userId })
      .from(guildMembers)
      .where(eq(guildMembers.guildId, guildId));

    if (members.length === 0) return { bots: [], commands: [] };

    const installedBots = await db
      .select({
        id: botApplications.id,
        name: botApplications.name,
        description: botApplications.description,
        botUserId: botApplications.botUserId,
        intents: botApplications.intents,
        botUser: {
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
          isBot: userTable.isBot,
        },
      })
      .from(botApplications)
      .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
      .where(
        inArray(
          botApplications.botUserId,
          members.map((m) => m.userId),
        ),
      );

    if (installedBots.length === 0) return { bots: [], commands: [] };

    const cmds = await db
      .select()
      .from(botCommands)
      .where(
        and(
          inArray(
            botCommands.botApplicationId,
            installedBots.map((b) => b.id),
          ),
          or(isNull(botCommands.guildId), eq(botCommands.guildId, guildId)),
        ),
      )
      .orderBy(asc(botCommands.name));

    const botMap = new Map(installedBots.map((b) => [b.id, b]));
    return {
      bots: installedBots,
      commands: cmds.map((c) => ({
        ...c,
        bot: botMap.get(c.botApplicationId) ?? null,
      })),
    };
  },

  async invokeSlashCommand(
    channelId: string,
    userId: string,
    input: { commandId: string; args: Record<string, string> },
  ) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.SEND_MESSAGES,
    );
    if (access.isDm || !access.channel.guildId) {
      throw new BadRequestError("Slash commands are only supported in server channels");
    }

    const [cmd] = await db
      .select()
      .from(botCommands)
      .where(eq(botCommands.id, input.commandId))
      .limit(1);
    if (!cmd) {
      throw new NotFoundError("Slash command not found");
    }
    if (cmd.guildId && cmd.guildId !== access.channel.guildId) {
      throw new BadRequestError("Command is not registered for this server");
    }

    const [bot] = await db
      .select({
        id: botApplications.id,
        name: botApplications.name,
        botUserId: botApplications.botUserId,
        username: userTable.username,
      })
      .from(botApplications)
      .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
      .where(eq(botApplications.id, cmd.botApplicationId))
      .limit(1);

    if (!bot) {
      throw new NotFoundError("Bot application not found");
    }

    const [botMember] = await db
      .select()
      .from(guildMembers)
      .where(
        and(
          eq(guildMembers.guildId, access.channel.guildId),
          eq(guildMembers.userId, bot.botUserId),
        ),
      )
      .limit(1);

    if (!botMember) {
      throw new ForbiddenError(`${bot.name} is not installed in this server`);
    }

    const argSummary = Object.entries(input.args)
      .filter(([, val]) => val.trim().length > 0)
      .map(([k, val]) => `${k}: ${val}`)
      .join(" ");
    const invocationContent = argSummary ? `/${cmd.name} ${argSummary}` : `/${cmd.name}`;

    const msgId = generateId();
    const [inserted] = await db.transaction(async (tx) => {
      const [msg] = await tx
        .insert(messages)
        .values({
          id: msgId,
          channelId,
          authorId: userId,
          content: invocationContent,
          type: "slash_command",
          metadata: {
            commandId: cmd.id,
            commandName: cmd.name,
            botId: bot.id,
            botName: bot.name,
            botUserId: bot.botUserId,
            args: input.args,
          },
        })
        .returning();

      await tx
        .update(channels)
        .set({ lastMessageId: msgId })
        .where(eq(channels.id, channelId));

      return [msg];
    });

    if (!inserted) {
      throw new BadRequestError("Failed to record command invocation");
    }

    const [hydratedInvocation] = await hydrateMessages([inserted], userId);
    await gatewayHub.dispatchToChannel(
      channelId,
      "MESSAGE_CREATE",
      hydratedInvocation,
      GatewayIntents.GUILD_MESSAGES,
    );

    const interaction: SlashCommandInteraction = {
      id: generateId(),
      type: "slash_command",
      guildId: access.channel.guildId,
      channelId,
      commandId: cmd.id,
      commandName: cmd.name,
      botId: bot.id,
      botUserId: bot.botUserId,
      args: input.args,
      invocationMessageId: msgId,
      user: hydratedInvocation?.author ?? {
        id: userId,
        name: "Unknown",
        username: null,
        isBot: false,
      },
    };
    gatewayHub.dispatchToUsers([bot.botUserId], "INTERACTION_CREATE", interaction, 0);

    return { invocation: hydratedInvocation };
  },
};
