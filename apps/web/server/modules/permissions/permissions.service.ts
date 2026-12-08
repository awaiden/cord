import { and, eq } from "drizzle-orm";
import {
  computeBasePermissions,
  computeChannelPermissions,
  DEFAULT_EVERYONE_PERMISSIONS,
  hasPermission,
  PermissionFlags,
} from "@cord/shared/permissions";
import { ForbiddenError, NotFoundError } from "../../common/errors";
import {
  channelPermissionOverwrites,
  channels,
  db,
  dmRecipients,
  guildMembers,
  guilds,
  memberRoles,
  roles,
} from "../../db";

export interface MemberPermissionContext {
  guild: typeof guilds.$inferSelect;
  member: typeof guildMembers.$inferSelect;
  isOwner: boolean;
  everyoneRole: typeof roles.$inferSelect;
  allGuildRoles: Array<typeof roles.$inferSelect>;
  assignedRoles: Array<typeof roles.$inferSelect>;
  memberRoleIds: string[];
  highestPosition: number;
  basePermissions: bigint;
}

export const permissionsService = {
  async getMemberContext(guildId: string, userId: string): Promise<MemberPermissionContext> {
    const [guild] = await db.select().from(guilds).where(eq(guilds.id, guildId)).limit(1);
    if (!guild) {
      throw new NotFoundError("Guild not found");
    }

    const [member] = await db
      .select()
      .from(guildMembers)
      .where(and(eq(guildMembers.guildId, guildId), eq(guildMembers.userId, userId)))
      .limit(1);

    if (!member) {
      throw new ForbiddenError("You are not a member of this server");
    }

    const allGuildRoles = await db.select().from(roles).where(eq(roles.guildId, guildId));
    const everyoneRole = allGuildRoles.find((r) => r.isEveryone) ?? allGuildRoles[0];
    if (!everyoneRole) {
      throw new NotFoundError("Guild @everyone role missing");
    }

    const memberRoleRows = await db
      .select()
      .from(memberRoles)
      .where(and(eq(memberRoles.guildId, guildId), eq(memberRoles.userId, userId)));

    const assignedRoleIdSet = new Set(memberRoleRows.map((mr) => mr.roleId));
    const assignedRoles = allGuildRoles.filter((r) => assignedRoleIdSet.has(r.id));
    const memberRoleIds = [everyoneRole.id, ...assignedRoles.map((r) => r.id)];

    const isOwner = guild.ownerId === userId;
    const highestPosition = isOwner
      ? Number.MAX_SAFE_INTEGER
      : Math.max(everyoneRole.position, ...assignedRoles.map((r) => r.position));

    const basePermissions = computeBasePermissions({
      isOwner,
      everyonePermissions: everyoneRole.permissions,
      rolePermissions: assignedRoles.map((r) => r.permissions),
    });

    return {
      guild,
      member,
      isOwner,
      everyoneRole,
      allGuildRoles,
      assignedRoles,
      memberRoleIds,
      highestPosition,
      basePermissions,
    };
  },

  async assertGuildPermission(
    guildId: string,
    userId: string,
    flag: bigint,
  ): Promise<MemberPermissionContext> {
    const ctx = await this.getMemberContext(guildId, userId);
    if (!hasPermission(ctx.basePermissions, flag)) {
      throw new ForbiddenError("Missing required server permission");
    }
    return ctx;
  },

  async getChannelPermissions(channelId: string, userId: string) {
    const [channel] = await db.select().from(channels).where(eq(channels.id, channelId)).limit(1);
    if (!channel) {
      throw new NotFoundError("Channel not found");
    }

    if (!channel.guildId) {
      const [recipient] = await db
        .select()
        .from(dmRecipients)
        .where(and(eq(dmRecipients.channelId, channelId), eq(dmRecipients.userId, userId)))
        .limit(1);

      if (!recipient) {
        throw new ForbiddenError("You do not have access to this direct message");
      }

      const dmPermissions =
        DEFAULT_EVERYONE_PERMISSIONS |
        (channel.ownerId === userId ? PermissionFlags.MANAGE_MESSAGES : 0n);

      return {
        channel,
        isDm: true,
        isOwner: channel.ownerId === userId,
        permissions: dmPermissions,
        memberContext: null as MemberPermissionContext | null,
      };
    }

    const memberContext = await this.getMemberContext(channel.guildId, userId);
    const overwrites = await db
      .select()
      .from(channelPermissionOverwrites)
      .where(eq(channelPermissionOverwrites.channelId, channelId));

    const permissions = computeChannelPermissions({
      isOwner: memberContext.isOwner,
      everyoneRoleId: memberContext.everyoneRole.id,
      memberRoleIds: memberContext.memberRoleIds,
      memberId: userId,
      basePermissions: memberContext.basePermissions,
      overwrites,
    });

    return {
      channel,
      isDm: false,
      isOwner: memberContext.isOwner,
      permissions,
      memberContext,
    };
  },

  async assertChannelPermission(channelId: string, userId: string, flag: bigint) {
    const access = await this.getChannelPermissions(channelId, userId);
    if (!hasPermission(access.permissions, flag)) {
      throw new ForbiddenError("Missing required channel permission");
    }
    return access;
  },

  async getViewableChannelIds(guildId: string, userId: string): Promise<Set<string>> {
    const ctx = await this.getMemberContext(guildId, userId);
    const guildChannels = await db.select().from(channels).where(eq(channels.guildId, guildId));
    if (guildChannels.length === 0) return new Set();

    const allOverwrites = await db
      .select()
      .from(channelPermissionOverwrites)
      .where(eq(channels.guildId, guildId))
      .innerJoin(channels, eq(channelPermissionOverwrites.channelId, channels.id));

    const overwritesByChannel = new Map<string, Array<typeof channelPermissionOverwrites.$inferSelect>>();
    for (const row of allOverwrites) {
      const list = overwritesByChannel.get(row.channel_permission_overwrites.channelId) ?? [];
      list.push(row.channel_permission_overwrites);
      overwritesByChannel.set(row.channel_permission_overwrites.channelId, list);
    }

    const viewable = new Set<string>();
    for (const ch of guildChannels) {
      const perms = computeChannelPermissions({
        isOwner: ctx.isOwner,
        everyoneRoleId: ctx.everyoneRole.id,
        memberRoleIds: ctx.memberRoleIds,
        memberId: userId,
        basePermissions: ctx.basePermissions,
        overwrites: overwritesByChannel.get(ch.id) ?? [],
      });
      if (hasPermission(perms, PermissionFlags.VIEW_CHANNEL)) {
        viewable.add(ch.id);
      }
    }
    return viewable;
  },

  async getUsersWithChannelAccess(guildId: string, channelId: string): Promise<string[]> {
    const [guild] = await db.select().from(guilds).where(eq(guilds.id, guildId)).limit(1);
    if (!guild) return [];

    const members = await db
      .select({ userId: guildMembers.userId })
      .from(guildMembers)
      .where(eq(guildMembers.guildId, guildId));

    const guildRoles = await db.select().from(roles).where(eq(roles.guildId, guildId));
    const everyoneRole = guildRoles.find((r) => r.isEveryone);
    if (!everyoneRole) return members.map((m) => m.userId);

    const roleById = new Map(guildRoles.map((r) => [r.id, r]));
    const allMemberRoles = await db
      .select()
      .from(memberRoles)
      .where(eq(memberRoles.guildId, guildId));

    const rolesByUser = new Map<string, string[]>();
    for (const mr of allMemberRoles) {
      const list = rolesByUser.get(mr.userId) ?? [];
      list.push(mr.roleId);
      rolesByUser.set(mr.userId, list);
    }

    const overwrites = await db
      .select()
      .from(channelPermissionOverwrites)
      .where(eq(channelPermissionOverwrites.channelId, channelId));

    const allowedUsers: string[] = [];
    for (const member of members) {
      const isOwner = guild.ownerId === member.userId;
      const assignedIds = rolesByUser.get(member.userId) ?? [];
      const basePermissions = computeBasePermissions({
        isOwner,
        everyonePermissions: everyoneRole.permissions,
        rolePermissions: assignedIds
          .map((id) => roleById.get(id)?.permissions)
          .filter((p): p is string => Boolean(p)),
      });
      const channelPermissions = computeChannelPermissions({
        isOwner,
        everyoneRoleId: everyoneRole.id,
        memberRoleIds: [everyoneRole.id, ...assignedIds],
        memberId: member.userId,
        basePermissions,
        overwrites,
      });
      if (hasPermission(channelPermissions, PermissionFlags.VIEW_CHANNEL)) {
        allowedUsers.push(member.userId);
      }
    }
    return allowedUsers;
  },
};
