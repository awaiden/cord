import { and, asc, eq, inArray } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import {
  canModerateTargetMember,
  DEFAULT_EVERYONE_PERMISSIONS,
  PermissionFlags,
  serializePermissions,
} from "@cord/shared/permissions";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import {
  channels,
  db,
  guildBans,
  guildMembers,
  guilds,
  memberRoles,
  roles,
  user as userTable,
} from "../../db";
import { gatewayHub } from "../../gateway/runtime";
import { permissionsService } from "../permissions/permissions.service";

export const guildsService = {
  async listForUser(userId: string) {
    const memberships = await db
      .select({ guildId: guildMembers.guildId })
      .from(guildMembers)
      .where(eq(guildMembers.userId, userId));

    if (memberships.length === 0) return [];

    return db
      .select()
      .from(guilds)
      .where(
        inArray(
          guilds.id,
          memberships.map((m) => m.guildId),
        ),
      )
      .orderBy(asc(guilds.createdAt));
  },

  async create(userId: string, input: { name: string; description?: string }) {
    const guildId = generateId();
    const everyoneRoleId = generateId();
    const categoryId = generateId();
    const generalChannelId = generateId();
    const announcementsChannelId = generateId();
    const voiceCategoryId = generateId();
    const voiceGeneralChannelId = generateId();

    const created = await db.transaction(async (tx) => {
      const [guild] = await tx
        .insert(guilds)
        .values({
          id: guildId,
          name: input.name,
          description: input.description ?? null,
          ownerId: userId,
          systemChannelId: generalChannelId,
        })
        .returning();

      await tx.insert(guildMembers).values({
        guildId,
        userId,
      });

      await tx.insert(roles).values({
        id: everyoneRoleId,
        guildId,
        name: "@everyone",
        color: "#99aab5",
        position: 0,
        permissions: serializePermissions(DEFAULT_EVERYONE_PERMISSIONS),
        hoist: false,
        mentionable: false,
        isEveryone: true,
      });

      await tx.insert(channels).values([
        {
          id: categoryId,
          guildId,
          parentId: null,
          type: "category",
          name: "Text Channels",
          position: 0,
        },
        {
          id: generalChannelId,
          guildId,
          parentId: categoryId,
          type: "text",
          name: "general",
          topic: `Welcome to ${input.name}!`,
          position: 1,
        },
        {
          id: announcementsChannelId,
          guildId,
          parentId: categoryId,
          type: "announcement",
          name: "announcements",
          topic: "Server announcements and updates",
          position: 2,
        },
        {
          id: voiceCategoryId,
          guildId,
          parentId: null,
          type: "category",
          name: "Voice Channels",
          position: 10,
        },
        {
          id: voiceGeneralChannelId,
          guildId,
          parentId: voiceCategoryId,
          type: "voice",
          name: "General",
          topic: "Hangout and voice chat",
          position: 11,
        },
      ]);

      return guild;
    });

    if (created) {
      gatewayHub.dispatchToUsers([userId], "GUILD_CREATE", created, GatewayIntents.GUILDS);
    }

    return created;
  },

  async getDetails(guildId: string, userId: string) {
    const ctx = await permissionsService.getMemberContext(guildId, userId);
    const guildRoles = await db
      .select()
      .from(roles)
      .where(eq(roles.guildId, guildId))
      .orderBy(asc(roles.position));

    return {
      guild: ctx.guild,
      isOwner: ctx.isOwner,
      myPermissions: serializePermissions(ctx.basePermissions),
      myHighestPosition: ctx.highestPosition,
      roles: guildRoles,
    };
  },

  async update(
    guildId: string,
    userId: string,
    input: { name?: string; description?: string | null; systemChannelId?: string | null },
  ) {
    await permissionsService.assertGuildPermission(guildId, userId, PermissionFlags.MANAGE_GUILD);

    if (input.systemChannelId) {
      const [ch] = await db
        .select({ id: channels.id, guildId: channels.guildId, type: channels.type })
        .from(channels)
        .where(eq(channels.id, input.systemChannelId))
        .limit(1);
      if (!ch || ch.guildId !== guildId) {
        throw new BadRequestError("System channel must belong to this server");
      }
      if (ch.type === "category" || ch.type === "voice") {
        throw new BadRequestError("System channel must be a text or announcement channel");
      }
    }

    const [updated] = await db
      .update(guilds)
      .set(input)
      .where(eq(guilds.id, guildId))
      .returning();

    if (!updated) {
      throw new NotFoundError("Guild not found");
    }

    await gatewayHub.dispatchToGuild(guildId, "GUILD_UPDATE", updated, GatewayIntents.GUILDS);
    return updated;
  },

  async remove(guildId: string, userId: string) {
    const ctx = await permissionsService.getMemberContext(guildId, userId);
    if (!ctx.isOwner) {
      throw new ForbiddenError("Only the server owner can delete this server");
    }

    const memberIds = await db
      .select({ userId: guildMembers.userId })
      .from(guildMembers)
      .where(eq(guildMembers.guildId, guildId));

    const [deleted] = await db.delete(guilds).where(eq(guilds.id, guildId)).returning();
    if (!deleted) {
      throw new NotFoundError("Guild not found");
    }

    gatewayHub.dispatchToUsers(
      memberIds.map((m) => m.userId),
      "GUILD_DELETE",
      { guildId },
      GatewayIntents.GUILDS,
    );

    return deleted;
  },

  async leave(guildId: string, userId: string) {
    const ctx = await permissionsService.getMemberContext(guildId, userId);
    if (ctx.isOwner) {
      throw new BadRequestError("Server owner cannot leave; delete the server instead");
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(memberRoles)
        .where(and(eq(memberRoles.guildId, guildId), eq(memberRoles.userId, userId)));
      await tx
        .delete(guildMembers)
        .where(and(eq(guildMembers.guildId, guildId), eq(guildMembers.userId, userId)));
    });

    await gatewayHub.evictUserFromGuildVoice(guildId, userId);

    await gatewayHub.dispatchToGuild(
      guildId,
      "GUILD_MEMBER_REMOVE",
      { guildId, userId },
      GatewayIntents.GUILD_MEMBERS,
    );
    gatewayHub.dispatchToUsers([userId], "GUILD_DELETE", { guildId }, GatewayIntents.GUILDS);
  },

  async listMembers(guildId: string, userId: string) {
    await permissionsService.getMemberContext(guildId, userId);

    const rows = await db
      .select({
        guildId: guildMembers.guildId,
        userId: guildMembers.userId,
        nickname: guildMembers.nickname,
        joinedAt: guildMembers.joinedAt,
        user: {
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
          image: userTable.image,
          isBot: userTable.isBot,
          bio: userTable.bio,
          status: userTable.status,
          customStatus: userTable.customStatus,
        },
      })
      .from(guildMembers)
      .innerJoin(userTable, eq(guildMembers.userId, userTable.id))
      .where(eq(guildMembers.guildId, guildId))
      .orderBy(asc(guildMembers.joinedAt));

    const roleAssignments = await db
      .select()
      .from(memberRoles)
      .where(eq(memberRoles.guildId, guildId));

    const roleMap = new Map<string, string[]>();
    for (const ra of roleAssignments) {
      const list = roleMap.get(ra.userId) ?? [];
      list.push(ra.roleId);
      roleMap.set(ra.userId, list);
    }

    const presences = gatewayHub.getPresenceMap(rows.map((r) => r.userId));

    return rows.map((row) => ({
      ...row,
      roleIds: roleMap.get(row.userId) ?? [],
      liveStatus: presences[row.userId] ?? "offline",
    }));
  },

  async updateMemberRoles(
    guildId: string,
    actorId: string,
    targetUserId: string,
    roleIds: string[],
  ) {
    const actorCtx = await permissionsService.assertGuildPermission(
      guildId,
      actorId,
      PermissionFlags.MANAGE_ROLES,
    );
    const targetCtx = await permissionsService.getMemberContext(guildId, targetUserId);

    if (actorId !== targetUserId) {
      if (
        !canModerateTargetMember(
          actorCtx.highestPosition,
          targetCtx.highestPosition,
          actorCtx.isOwner,
          targetCtx.isOwner,
        )
      ) {
        throw new ForbiddenError("Cannot modify roles for a member with equal or higher role");
      }
    }

    const validRoles = actorCtx.allGuildRoles.filter((r) => !r.isEveryone && !r.managedBotId);
    const validRoleMap = new Map(validRoles.map((r) => [r.id, r]));
    const uniqueTargetRoleIds = Array.from(new Set(roleIds));

    for (const rid of uniqueTargetRoleIds) {
      const role = validRoleMap.get(rid);
      if (!role) {
        throw new BadRequestError(`Invalid or managed role: ${rid}`);
      }
      if (!actorCtx.isOwner && role.position >= actorCtx.highestPosition) {
        throw new ForbiddenError(`Cannot assign role "${role.name}" above or equal to your highest role`);
      }
    }

    // Preserve any managed bot roles already on the target
    const preservedManagedIds = targetCtx.assignedRoles
      .filter((r) => r.managedBotId !== null)
      .map((r) => r.id);

    const finalRoleIds = Array.from(new Set([...uniqueTargetRoleIds, ...preservedManagedIds]));

    await db.transaction(async (tx) => {
      await tx
        .delete(memberRoles)
        .where(and(eq(memberRoles.guildId, guildId), eq(memberRoles.userId, targetUserId)));

      if (finalRoleIds.length > 0) {
        await tx.insert(memberRoles).values(
          finalRoleIds.map((roleId) => ({
            guildId,
            userId: targetUserId,
            roleId,
          })),
        );
      }
    });

    await gatewayHub.dispatchToGuild(
      guildId,
      "GUILD_MEMBER_UPDATE",
      { guildId, userId: targetUserId, roleIds: finalRoleIds },
      GatewayIntents.GUILD_MEMBERS,
    );

    return { guildId, userId: targetUserId, roleIds: finalRoleIds };
  },

  async kickMember(guildId: string, actorId: string, targetUserId: string) {
    if (actorId === targetUserId) {
      throw new BadRequestError("Cannot kick yourself");
    }
    const actorCtx = await permissionsService.assertGuildPermission(
      guildId,
      actorId,
      PermissionFlags.KICK_MEMBERS,
    );
    const targetCtx = await permissionsService.getMemberContext(guildId, targetUserId);

    if (
      !canModerateTargetMember(
        actorCtx.highestPosition,
        targetCtx.highestPosition,
        actorCtx.isOwner,
        targetCtx.isOwner,
      )
    ) {
      throw new ForbiddenError("Cannot kick a member with equal or higher role");
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(memberRoles)
        .where(and(eq(memberRoles.guildId, guildId), eq(memberRoles.userId, targetUserId)));
      await tx
        .delete(guildMembers)
        .where(and(eq(guildMembers.guildId, guildId), eq(guildMembers.userId, targetUserId)));
    });

    await gatewayHub.evictUserFromGuildVoice(guildId, targetUserId);

    await gatewayHub.dispatchToGuild(
      guildId,
      "GUILD_MEMBER_REMOVE",
      { guildId, userId: targetUserId },
      GatewayIntents.GUILD_MEMBERS,
    );
    gatewayHub.dispatchToUsers([targetUserId], "GUILD_DELETE", { guildId }, GatewayIntents.GUILDS);
  },

  async listBans(guildId: string, actorId: string) {
    await permissionsService.assertGuildPermission(guildId, actorId, PermissionFlags.BAN_MEMBERS);
    return db
      .select({
        guildId: guildBans.guildId,
        userId: guildBans.userId,
        reason: guildBans.reason,
        bannedById: guildBans.bannedById,
        createdAt: guildBans.createdAt,
        user: {
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
          isBot: userTable.isBot,
        },
      })
      .from(guildBans)
      .innerJoin(userTable, eq(guildBans.userId, userTable.id))
      .where(eq(guildBans.guildId, guildId));
  },

  async banMember(guildId: string, actorId: string, targetUserId: string, reason?: string) {
    if (actorId === targetUserId) {
      throw new BadRequestError("Cannot ban yourself");
    }
    const actorCtx = await permissionsService.assertGuildPermission(
      guildId,
      actorId,
      PermissionFlags.BAN_MEMBERS,
    );

    const [targetMember] = await db
      .select()
      .from(guildMembers)
      .where(and(eq(guildMembers.guildId, guildId), eq(guildMembers.userId, targetUserId)))
      .limit(1);

    if (targetMember) {
      const targetCtx = await permissionsService.getMemberContext(guildId, targetUserId);
      if (
        !canModerateTargetMember(
          actorCtx.highestPosition,
          targetCtx.highestPosition,
          actorCtx.isOwner,
          targetCtx.isOwner,
        )
      ) {
        throw new ForbiddenError("Cannot ban a member with equal or higher role");
      }
    }

    const [ban] = await db.transaction(async (tx) => {
      await tx
        .delete(memberRoles)
        .where(and(eq(memberRoles.guildId, guildId), eq(memberRoles.userId, targetUserId)));
      await tx
        .delete(guildMembers)
        .where(and(eq(guildMembers.guildId, guildId), eq(guildMembers.userId, targetUserId)));

      return tx
        .insert(guildBans)
        .values({
          guildId,
          userId: targetUserId,
          reason: reason ?? null,
          bannedById: actorId,
        })
        .onConflictDoUpdate({
          target: [guildBans.guildId, guildBans.userId],
          set: { reason: reason ?? null, bannedById: actorId },
        })
        .returning();
    });

    await gatewayHub.evictUserFromGuildVoice(guildId, targetUserId);

    await gatewayHub.dispatchToGuild(
      guildId,
      "GUILD_BAN_ADD",
      { guildId, userId: targetUserId, reason: reason ?? null },
      GatewayIntents.GUILD_MEMBERS,
    );
    gatewayHub.dispatchToUsers([targetUserId], "GUILD_DELETE", { guildId }, GatewayIntents.GUILDS);

    return ban;
  },

  async unbanMember(guildId: string, actorId: string, targetUserId: string) {
    await permissionsService.assertGuildPermission(guildId, actorId, PermissionFlags.BAN_MEMBERS);
    const [deleted] = await db
      .delete(guildBans)
      .where(and(eq(guildBans.guildId, guildId), eq(guildBans.userId, targetUserId)))
      .returning();

    if (!deleted) {
      throw new NotFoundError("Ban record not found");
    }
    return deleted;
  },
};
