import { and, asc, eq, inArray } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import {
  computeChannelPermissions,
  hasPermission,
  PermissionFlags,
  serializePermissions,
} from "@cord/shared/permissions";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import {
  channelPermissionOverwrites,
  channelReadStates,
  channels,
  db,
} from "../../db";
import { gatewayHub } from "../../gateway/runtime";
import { permissionsService } from "../permissions/permissions.service";

function normalizeChannelName(
  name: string,
  type: "category" | "text" | "announcement" | "voice",
): string {
  if (type === "category" || type === "voice") return name.trim();
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "channel";
}

export const channelsService = {
  async listForGuild(guildId: string, userId: string) {
    const ctx = await permissionsService.getMemberContext(guildId, userId);

    const guildChannels = await db
      .select()
      .from(channels)
      .where(eq(channels.guildId, guildId))
      .orderBy(asc(channels.position), asc(channels.createdAt));

    if (guildChannels.length === 0) return [];

    const channelIds = guildChannels.map((c) => c.id);
    const overwrites = await db
      .select()
      .from(channelPermissionOverwrites)
      .where(inArray(channelPermissionOverwrites.channelId, channelIds));

    const overwritesByChannel = new Map<
      string,
      Array<typeof channelPermissionOverwrites.$inferSelect>
    >();
    for (const ow of overwrites) {
      const list = overwritesByChannel.get(ow.channelId) ?? [];
      list.push(ow);
      overwritesByChannel.set(ow.channelId, list);
    }

    const readStates = await db
      .select()
      .from(channelReadStates)
      .where(
        and(eq(channelReadStates.userId, userId), inArray(channelReadStates.channelId, channelIds)),
      );
    const readMap = new Map(readStates.map((r) => [r.channelId, r.lastReadMessageId]));

    return guildChannels
      .map((ch) => {
        const chOverwrites = overwritesByChannel.get(ch.id) ?? [];
        const perms = computeChannelPermissions({
          isOwner: ctx.isOwner,
          everyoneRoleId: ctx.everyoneRole.id,
          memberRoleIds: ctx.memberRoleIds,
          memberId: userId,
          basePermissions: ctx.basePermissions,
          overwrites: chOverwrites,
        });
        const canView = hasPermission(perms, PermissionFlags.VIEW_CHANNEL);
        const lastReadId = readMap.get(ch.id) ?? null;
        const unread = Boolean(ch.lastMessageId && (!lastReadId || ch.lastMessageId > lastReadId));
        return {
          ...ch,
          permissions: serializePermissions(perms),
          overwrites: chOverwrites,
          lastReadMessageId: lastReadId,
          unread,
          canView,
        };
      })
      .filter((ch) => ch.canView)
      .map(({ canView: _canView, ...rest }) => rest);
  },

  async create(
    guildId: string,
    userId: string,
    input: {
      name: string;
      type: "category" | "text" | "announcement" | "voice";
      parentId?: string | null;
      topic?: string | null;
    },
  ) {
    await permissionsService.assertGuildPermission(
      guildId,
      userId,
      PermissionFlags.MANAGE_CHANNELS,
    );

    if (input.parentId) {
      const [parent] = await db
        .select()
        .from(channels)
        .where(eq(channels.id, input.parentId))
        .limit(1);
      if (!parent || parent.guildId !== guildId || parent.type !== "category") {
        throw new BadRequestError("Parent must be a valid category in this server");
      }
    }

    const existing = await db
      .select({ position: channels.position })
      .from(channels)
      .where(eq(channels.guildId, guildId));
    const maxPos = existing.reduce((acc, c) => Math.max(acc, c.position), -1);

    const [created] = await db
      .insert(channels)
      .values({
        id: generateId(),
        guildId,
        parentId: input.type === "category" ? null : (input.parentId ?? null),
        type: input.type,
        name: normalizeChannelName(input.name, input.type),
        topic: input.topic ?? null,
        position: maxPos + 1,
      })
      .returning();

    if (created) {
      await gatewayHub.dispatchToGuild(
        guildId,
        "CHANNEL_CREATE",
        created,
        GatewayIntents.GUILDS,
        created.id,
      );
    }

    return created;
  },

  async update(
    channelId: string,
    userId: string,
    input: { name?: string; topic?: string | null; parentId?: string | null; position?: number },
  ) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.MANAGE_CHANNELS,
    );
    if (access.isDm || !access.channel.guildId) {
      throw new ForbiddenError("Cannot edit DM channel metadata here");
    }

    const chType =
      access.channel.type === "category" ||
      access.channel.type === "announcement" ||
      access.channel.type === "voice"
        ? access.channel.type
        : "text";

    const updatePayload: Partial<typeof channels.$inferInsert> = {};
    if (input.name !== undefined) {
      updatePayload.name = normalizeChannelName(input.name, chType);
    }
    if (input.topic !== undefined) updatePayload.topic = input.topic;
    if (input.parentId !== undefined) updatePayload.parentId = input.parentId;
    if (input.position !== undefined) updatePayload.position = input.position;

    const [updated] = await db
      .update(channels)
      .set(updatePayload)
      .where(eq(channels.id, channelId))
      .returning();

    if (!updated) {
      throw new NotFoundError("Channel not found");
    }

    await gatewayHub.dispatchToGuild(
      access.channel.guildId,
      "CHANNEL_UPDATE",
      updated,
      GatewayIntents.GUILDS,
      updated.id,
    );

    return updated;
  },

  async remove(channelId: string, userId: string) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.MANAGE_CHANNELS,
    );
    if (access.isDm || !access.channel.guildId) {
      throw new ForbiddenError("Cannot delete a DM channel");
    }

    const [deleted] = await db.delete(channels).where(eq(channels.id, channelId)).returning();
    if (!deleted) {
      throw new NotFoundError("Channel not found");
    }

    await gatewayHub.evictVoiceChannel(channelId);

    await gatewayHub.dispatchToGuild(
      access.channel.guildId,
      "CHANNEL_DELETE",
      { guildId: access.channel.guildId, channelId },
      GatewayIntents.GUILDS,
    );

    return deleted;
  },

  async upsertOverwrite(
    channelId: string,
    userId: string,
    input: { targetType: "role" | "member"; targetId: string; allow: string; deny: string },
  ) {
    const access = await permissionsService.getChannelPermissions(channelId, userId);
    if (access.isDm || !access.channel.guildId) {
      throw new ForbiddenError("DMs do not support permission overwrites");
    }

    const canManage =
      hasPermission(access.permissions, PermissionFlags.MANAGE_ROLES) ||
      hasPermission(access.permissions, PermissionFlags.MANAGE_CHANNELS) ||
      hasPermission(access.memberContext?.basePermissions ?? 0n, PermissionFlags.MANAGE_ROLES);

    if (!canManage) {
      throw new ForbiddenError("Requires Manage Roles or Manage Channels permission");
    }

    const [overwrite] = await db
      .insert(channelPermissionOverwrites)
      .values({
        id: generateId(),
        channelId,
        targetType: input.targetType,
        targetId: input.targetId,
        allow: input.allow,
        deny: input.deny,
      })
      .onConflictDoUpdate({
        target: [
          channelPermissionOverwrites.channelId,
          channelPermissionOverwrites.targetType,
          channelPermissionOverwrites.targetId,
        ],
        set: { allow: input.allow, deny: input.deny },
      })
      .returning();

    await gatewayHub.dispatchToGuild(
      access.channel.guildId,
      "CHANNEL_UPDATE",
      { id: channelId, guildId: access.channel.guildId },
      GatewayIntents.GUILDS,
    );

    return overwrite;
  },

  async deleteOverwrite(channelId: string, userId: string, targetId: string) {
    const access = await permissionsService.getChannelPermissions(channelId, userId);
    if (access.isDm || !access.channel.guildId) {
      throw new ForbiddenError("DMs do not support permission overwrites");
    }

    const canManage =
      hasPermission(access.permissions, PermissionFlags.MANAGE_ROLES) ||
      hasPermission(access.permissions, PermissionFlags.MANAGE_CHANNELS) ||
      hasPermission(access.memberContext?.basePermissions ?? 0n, PermissionFlags.MANAGE_ROLES);

    if (!canManage) {
      throw new ForbiddenError("Requires Manage Roles or Manage Channels permission");
    }

    await db
      .delete(channelPermissionOverwrites)
      .where(
        and(
          eq(channelPermissionOverwrites.channelId, channelId),
          eq(channelPermissionOverwrites.targetId, targetId),
        ),
      );

    await gatewayHub.dispatchToGuild(
      access.channel.guildId,
      "CHANNEL_UPDATE",
      { id: channelId, guildId: access.channel.guildId },
      GatewayIntents.GUILDS,
    );
  },

  async markRead(channelId: string, userId: string, lastReadMessageId?: string) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.VIEW_CHANNEL,
    );

    const targetMessageId = lastReadMessageId ?? access.channel.lastMessageId ?? null;
    await db
      .insert(channelReadStates)
      .values({
        userId,
        channelId,
        lastReadMessageId: targetMessageId,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [channelReadStates.userId, channelReadStates.channelId],
        set: { lastReadMessageId: targetMessageId, updatedAt: new Date() },
      });

    return { channelId, lastReadMessageId: targetMessageId };
  },
};
