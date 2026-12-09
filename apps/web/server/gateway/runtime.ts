import { eq, inArray, or } from "drizzle-orm";
import { hasPermission, PermissionFlags } from "@cord/shared/permissions";
import { hashToken } from "../common/crypto";
import {
  botApplications,
  channels,
  db,
  dmRecipients,
  friendships,
  guildMembers,
  user as userTable,
} from "../db";
import { permissionsService } from "../modules/permissions/permissions.service";
import { createGatewayHub } from "./hub";

export const gatewayHub = createGatewayHub({
  async resolveBotToken(token) {
    if (!token) return null;
    const tokenHash = hashToken(token);
    const rows = await db
      .select({
        intents: botApplications.intents,
        user: {
          id: userTable.id,
          username: userTable.username,
          name: userTable.name,
          image: userTable.image,
          isBot: userTable.isBot,
          status: userTable.status,
          customStatus: userTable.customStatus,
        },
      })
      .from(botApplications)
      .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
      .where(eq(botApplications.tokenHash, tokenHash))
      .limit(1);

    const match = rows[0];
    if (!match) return null;

    return {
      user: match.user,
      botIntents: match.intents,
    };
  },

  async getReadyPayload(userId) {
    const [u] = await db
      .select({
        id: userTable.id,
        username: userTable.username,
        name: userTable.name,
        image: userTable.image,
        isBot: userTable.isBot,
        status: userTable.status,
        customStatus: userTable.customStatus,
      })
      .from(userTable)
      .where(eq(userTable.id, userId))
      .limit(1);

    const memberGuilds = await db
      .select({ guildId: guildMembers.guildId })
      .from(guildMembers)
      .where(eq(guildMembers.userId, userId));

    const userDms = await db
      .select({ channelId: dmRecipients.channelId })
      .from(dmRecipients)
      .where(eq(dmRecipients.userId, userId));

    return {
      user: u ?? {
        id: userId,
        username: null,
        name: "Unknown",
        isBot: false,
        status: "online",
        customStatus: null,
      },
      guildIds: memberGuilds.map((g) => g.guildId),
      dmChannelIds: userDms.map((d) => d.channelId),
    };
  },

  async getGuildMemberIds(guildId) {
    const rows = await db
      .select({ userId: guildMembers.userId })
      .from(guildMembers)
      .where(eq(guildMembers.guildId, guildId));
    return rows.map((r) => r.userId);
  },

  async getChannelRecipientScope(channelId, senderUserId) {
    const [channel] = await db
      .select({ id: channels.id, guildId: channels.guildId })
      .from(channels)
      .where(eq(channels.id, channelId))
      .limit(1);

    if (!channel) {
      return { allowed: false, guildId: null, recipientIds: [] };
    }

    if (!channel.guildId) {
      const recipients = await db
        .select({ userId: dmRecipients.userId })
        .from(dmRecipients)
        .where(eq(dmRecipients.channelId, channelId));
      const recipientIds = recipients.map((r) => r.userId);
      const allowed = senderUserId ? recipientIds.includes(senderUserId) : true;
      return { allowed, guildId: null, recipientIds };
    }

    if (senderUserId) {
      try {
        const access = await permissionsService.getChannelPermissions(channelId, senderUserId);
        if (!hasPermission(access.permissions, PermissionFlags.VIEW_CHANNEL)) {
          return { allowed: false, guildId: channel.guildId, recipientIds: [] };
        }
      } catch {
        return { allowed: false, guildId: channel.guildId, recipientIds: [] };
      }
    }

    const recipientIds = await permissionsService.getUsersWithChannelAccess(
      channel.guildId,
      channelId,
    );
    return { allowed: true, guildId: channel.guildId, recipientIds };
  },

  async getRelatedUserIds(userId) {
    const myGuilds = await db
      .select({ guildId: guildMembers.guildId })
      .from(guildMembers)
      .where(eq(guildMembers.userId, userId));

    const related = new Set<string>();
    if (myGuilds.length > 0) {
      const guildPeers = await db
        .select({ userId: guildMembers.userId })
        .from(guildMembers)
        .where(
          inArray(
            guildMembers.guildId,
            myGuilds.map((g) => g.guildId),
          ),
        );
      for (const peer of guildPeers) related.add(peer.userId);
    }

    const myFriendships = await db
      .select({
        requesterId: friendships.requesterId,
        addresseeId: friendships.addresseeId,
      })
      .from(friendships)
      .where(or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId)));
    for (const f of myFriendships) {
      related.add(f.requesterId);
      related.add(f.addresseeId);
    }

    const myDmChannels = await db
      .select({ channelId: dmRecipients.channelId })
      .from(dmRecipients)
      .where(eq(dmRecipients.userId, userId));
    if (myDmChannels.length > 0) {
      const dmPeers = await db
        .select({ userId: dmRecipients.userId })
        .from(dmRecipients)
        .where(
          inArray(
            dmRecipients.channelId,
            myDmChannels.map((c) => c.channelId),
          ),
        );
      for (const peer of dmPeers) related.add(peer.userId);
    }

    related.delete(userId);
    return Array.from(related);
  },

  async updateUserStatus(userId, status, customStatus) {
    const patch: { status: typeof status; customStatus?: string | null } = { status };
    if (customStatus !== undefined) {
      patch.customStatus = customStatus;
    }
    await db.update(userTable).set(patch).where(eq(userTable.id, userId));
  },

  async canJoinVoiceChannel(channelId, userId) {
    try {
      const access = await permissionsService.getChannelPermissions(channelId, userId);
      if (access.channel.type !== "voice" || !access.channel.guildId) {
        return { allowed: false, canSpeak: false, guildId: null };
      }
      const allowed =
        hasPermission(access.permissions, PermissionFlags.VIEW_CHANNEL) &&
        hasPermission(access.permissions, PermissionFlags.CONNECT);
      const canSpeak = hasPermission(access.permissions, PermissionFlags.SPEAK);
      return { allowed, canSpeak, guildId: access.channel.guildId };
    } catch {
      return { allowed: false, canSpeak: false, guildId: null };
    }
  },
});
