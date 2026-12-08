import { and, count, desc, eq, sql } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId, generateInviteCode } from "@cord/shared/id";
import { PermissionFlags } from "@cord/shared/permissions";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import {
  channels,
  db,
  guildBans,
  guildInvites,
  guildMembers,
  guilds,
  messages,
  user as userTable,
} from "../../db";
import { gatewayHub } from "../../gateway/runtime";
import { permissionsService } from "../permissions/permissions.service";

export const invitesService = {
  async listForGuild(guildId: string, userId: string) {
    await permissionsService.assertGuildPermission(
      guildId,
      userId,
      PermissionFlags.CREATE_INVITES,
    );

    return db
      .select({
        code: guildInvites.code,
        guildId: guildInvites.guildId,
        channelId: guildInvites.channelId,
        creatorId: guildInvites.creatorId,
        maxUses: guildInvites.maxUses,
        uses: guildInvites.uses,
        expiresAt: guildInvites.expiresAt,
        createdAt: guildInvites.createdAt,
        creator: {
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
        },
      })
      .from(guildInvites)
      .innerJoin(userTable, eq(guildInvites.creatorId, userTable.id))
      .where(eq(guildInvites.guildId, guildId))
      .orderBy(desc(guildInvites.createdAt));
  },

  async create(
    guildId: string,
    userId: string,
    input: { channelId?: string; maxUses?: number | null; expiresInHours?: number | null },
  ) {
    await permissionsService.assertGuildPermission(
      guildId,
      userId,
      PermissionFlags.CREATE_INVITES,
    );

    if (input.channelId) {
      const [ch] = await db
        .select({ id: channels.id, guildId: channels.guildId })
        .from(channels)
        .where(eq(channels.id, input.channelId))
        .limit(1);
      if (!ch || ch.guildId !== guildId) {
        throw new BadRequestError("Channel does not belong to this server");
      }
    }

    const code = generateInviteCode();
    const expiresAt = input.expiresInHours
      ? new Date(Date.now() + input.expiresInHours * 3600 * 1000)
      : null;

    const [invite] = await db
      .insert(guildInvites)
      .values({
        code,
        guildId,
        channelId: input.channelId ?? null,
        creatorId: userId,
        maxUses: input.maxUses ?? null,
        expiresAt,
      })
      .returning();

    return invite;
  },

  async revoke(code: string, userId: string) {
    const [invite] = await db
      .select()
      .from(guildInvites)
      .where(eq(guildInvites.code, code))
      .limit(1);
    if (!invite) {
      throw new NotFoundError("Invite not found");
    }

    if (invite.creatorId !== userId) {
      await permissionsService.assertGuildPermission(
        invite.guildId,
        userId,
        PermissionFlags.MANAGE_GUILD,
      );
    }

    await db.delete(guildInvites).where(eq(guildInvites.code, code));
  },

  async getPreview(code: string) {
    const [row] = await db
      .select({
        code: guildInvites.code,
        guildId: guildInvites.guildId,
        channelId: guildInvites.channelId,
        maxUses: guildInvites.maxUses,
        uses: guildInvites.uses,
        expiresAt: guildInvites.expiresAt,
        guildName: guilds.name,
        guildDescription: guilds.description,
        guildIconUrl: guilds.iconUrl,
      })
      .from(guildInvites)
      .innerJoin(guilds, eq(guildInvites.guildId, guilds.id))
      .where(eq(guildInvites.code, code))
      .limit(1);

    if (!row) {
      throw new NotFoundError("Invite not found or expired");
    }
    if (row.expiresAt && row.expiresAt.getTime() < Date.now()) {
      throw new BadRequestError("This invite has expired");
    }
    if (row.maxUses !== null && row.uses >= row.maxUses) {
      throw new BadRequestError("This invite has reached its maximum number of uses");
    }

    const [memberStats] = await db
      .select({ total: count() })
      .from(guildMembers)
      .where(eq(guildMembers.guildId, row.guildId));

    return {
      code: row.code,
      guildId: row.guildId,
      channelId: row.channelId,
      guild: {
        id: row.guildId,
        name: row.guildName,
        description: row.guildDescription,
        iconUrl: row.guildIconUrl,
      },
      memberCount: Number(memberStats?.total ?? 0),
    };
  },

  async joinByCode(code: string, userId: string) {
    const [invite] = await db
      .select()
      .from(guildInvites)
      .where(eq(guildInvites.code, code))
      .limit(1);

    if (!invite) {
      throw new NotFoundError("Invite not found");
    }
    if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
      throw new BadRequestError("This invite has expired");
    }
    if (invite.maxUses !== null && invite.uses >= invite.maxUses) {
      throw new BadRequestError("This invite has reached its maximum number of uses");
    }

    const [ban] = await db
      .select()
      .from(guildBans)
      .where(and(eq(guildBans.guildId, invite.guildId), eq(guildBans.userId, userId)))
      .limit(1);
    if (ban) {
      throw new ForbiddenError("You are banned from this server");
    }

    const [existingMember] = await db
      .select()
      .from(guildMembers)
      .where(and(eq(guildMembers.guildId, invite.guildId), eq(guildMembers.userId, userId)))
      .limit(1);

    const [guild] = await db
      .select()
      .from(guilds)
      .where(eq(guilds.id, invite.guildId))
      .limit(1);
    if (!guild) {
      throw new NotFoundError("Guild not found");
    }

    if (existingMember) {
      return { guild, alreadyMember: true };
    }

    const [joiningUser] = await db
      .select({
        id: userTable.id,
        name: userTable.name,
        username: userTable.username,
        isBot: userTable.isBot,
        image: userTable.image,
        status: userTable.status,
      })
      .from(userTable)
      .where(eq(userTable.id, userId))
      .limit(1);

    let systemMessage: typeof messages.$inferSelect | null = null;
    await db.transaction(async (tx) => {
      await tx.insert(guildMembers).values({
        guildId: invite.guildId,
        userId,
      });

      await tx
        .update(guildInvites)
        .set({ uses: sql`${guildInvites.uses} + 1` })
        .where(eq(guildInvites.code, code));

      if (guild.systemChannelId && joiningUser) {
        const msgId = generateId();
        const [inserted] = await tx
          .insert(messages)
          .values({
            id: msgId,
            channelId: guild.systemChannelId,
            authorId: userId,
            content: `joined **${guild.name}**!`,
            type: "system",
          })
          .returning();
        systemMessage = inserted ?? null;

        await tx
          .update(channels)
          .set({ lastMessageId: msgId })
          .where(eq(channels.id, guild.systemChannelId));
      }
    });

    gatewayHub.dispatchToUsers([userId], "GUILD_CREATE", guild, GatewayIntents.GUILDS);

    await gatewayHub.dispatchToGuild(
      invite.guildId,
      "GUILD_MEMBER_ADD",
      {
        guildId: invite.guildId,
        userId,
        user: joiningUser,
      },
      GatewayIntents.GUILD_MEMBERS,
    );

    if (systemMessage && guild.systemChannelId && joiningUser) {
      await gatewayHub.dispatchToChannel(
        guild.systemChannelId,
        "MESSAGE_CREATE",
        {
          ...(systemMessage as typeof messages.$inferSelect),
          author: joiningUser,
          attachments: [],
          reactions: [],
          replyTo: null,
        },
        GatewayIntents.GUILD_MESSAGES,
      );
    }

    return { guild, alreadyMember: false };
  },
};
