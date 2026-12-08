import { and, desc, eq, inArray, or } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import {
  channelReadStates,
  channels,
  db,
  dmRecipients,
  friendships,
  user as userTable,
} from "../../db";
import { gatewayHub } from "../../gateway/runtime";

export const dmsService = {
  async listForUser(userId: string) {
    const myMemberships = await db
      .select({ channelId: dmRecipients.channelId })
      .from(dmRecipients)
      .where(eq(dmRecipients.userId, userId));

    if (myMemberships.length === 0) return [];
    const channelIds = myMemberships.map((m) => m.channelId);

    const dmChannels = await db
      .select()
      .from(channels)
      .where(and(inArray(channels.id, channelIds), inArray(channels.type, ["dm", "group_dm"])))
      .orderBy(desc(channels.lastMessageId), desc(channels.createdAt));

    if (dmChannels.length === 0) return [];

    const allRecipients = await db
      .select({
        channelId: dmRecipients.channelId,
        user: {
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
          image: userTable.image,
          isBot: userTable.isBot,
          status: userTable.status,
          customStatus: userTable.customStatus,
        },
      })
      .from(dmRecipients)
      .innerJoin(userTable, eq(dmRecipients.userId, userTable.id))
      .where(inArray(dmRecipients.channelId, channelIds));

    const allPeerIds = Array.from(new Set(allRecipients.map((r) => r.user.id)));
    const presences = gatewayHub.getPresenceMap(allPeerIds);

    const readStates = await db
      .select()
      .from(channelReadStates)
      .where(and(eq(channelReadStates.userId, userId), inArray(channelReadStates.channelId, channelIds)));
    const readMap = new Map(readStates.map((r) => [r.channelId, r.lastReadMessageId]));

    const recipientsByChannel = new Map<
      string,
      Array<(typeof allRecipients)[number]["user"] & { liveStatus: string }>
    >();
    for (const r of allRecipients) {
      const list = recipientsByChannel.get(r.channelId) ?? [];
      list.push({ ...r.user, liveStatus: presences[r.user.id] ?? "offline" });
      recipientsByChannel.set(r.channelId, list);
    }

    return dmChannels.map((ch) => {
      const lastReadId = readMap.get(ch.id) ?? null;
      const unread = Boolean(ch.lastMessageId && (!lastReadId || ch.lastMessageId > lastReadId));
      return {
        ...ch,
        unread,
        recipients: recipientsByChannel.get(ch.id) ?? [],
      };
    });
  },

  async createOrFindDm(userId: string, recipientId: string) {
    if (userId === recipientId) {
      throw new BadRequestError("Cannot open a DM with yourself");
    }

    const [target] = await db
      .select({ id: userTable.id, name: userTable.name, username: userTable.username })
      .from(userTable)
      .where(eq(userTable.id, recipientId))
      .limit(1);
    if (!target) {
      throw new NotFoundError("Recipient user not found");
    }

    const [block] = await db
      .select()
      .from(friendships)
      .where(
        and(
          eq(friendships.status, "blocked"),
          or(
            and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, recipientId)),
            and(eq(friendships.requesterId, recipientId), eq(friendships.addresseeId, userId)),
          ),
        ),
      )
      .limit(1);
    if (block) {
      throw new ForbiddenError("Cannot message a blocked user");
    }

    const myChannels = await db
      .select({ channelId: dmRecipients.channelId })
      .from(dmRecipients)
      .where(eq(dmRecipients.userId, userId));

    if (myChannels.length > 0) {
      const shared = await db
        .select({ channelId: dmRecipients.channelId })
        .from(dmRecipients)
        .innerJoin(channels, eq(dmRecipients.channelId, channels.id))
        .where(
          and(
            eq(dmRecipients.userId, recipientId),
            eq(channels.type, "dm"),
            inArray(
              dmRecipients.channelId,
              myChannels.map((c) => c.channelId),
            ),
          ),
        )
        .limit(1);

      if (shared[0]) {
        const list = await this.listForUser(userId);
        const found = list.find((c) => c.id === shared[0]!.channelId);
        if (found) return { channel: found, created: false };
      }
    }

    const channelId = generateId();
    await db.transaction(async (tx) => {
      await tx.insert(channels).values({
        id: channelId,
        guildId: null,
        type: "dm",
        name: target.username ?? target.name,
        position: 0,
      });
      await tx.insert(dmRecipients).values([
        { channelId, userId },
        { channelId, userId: recipientId },
      ]);
    });

    const list = await this.listForUser(userId);
    const channel = list.find((c) => c.id === channelId)!;

    gatewayHub.dispatchToUsers(
      [userId, recipientId],
      "DM_CHANNEL_CREATE",
      channel,
      GatewayIntents.DIRECT_MESSAGES,
    );

    return { channel, created: true };
  },

  async createGroupDm(userId: string, name: string, recipientIds: string[]) {
    const uniqueRecipients = Array.from(new Set(recipientIds.filter((id) => id !== userId)));
    if (uniqueRecipients.length === 0) {
      throw new BadRequestError("Select at least one other person for a group DM");
    }

    const validUsers = await db
      .select({ id: userTable.id, isBot: userTable.isBot })
      .from(userTable)
      .where(inArray(userTable.id, uniqueRecipients));

    if (validUsers.length !== uniqueRecipients.length) {
      throw new BadRequestError("One or more selected users were not found");
    }
    if (validUsers.some((u) => u.isBot)) {
      throw new BadRequestError("Bots cannot be added to Group DMs");
    }

    const allMemberIds = [userId, ...uniqueRecipients];
    const channelId = generateId();
    await db.transaction(async (tx) => {
      await tx.insert(channels).values({
        id: channelId,
        guildId: null,
        type: "group_dm",
        name,
        ownerId: userId,
        position: 0,
      });
      await tx
        .insert(dmRecipients)
        .values(allMemberIds.map((uid) => ({ channelId, userId: uid })));
    });

    const list = await this.listForUser(userId);
    const channel = list.find((c) => c.id === channelId)!;

    gatewayHub.dispatchToUsers(
      allMemberIds,
      "DM_CHANNEL_CREATE",
      channel,
      GatewayIntents.DIRECT_MESSAGES,
    );

    return channel;
  },

  async addGroupRecipient(channelId: string, actorId: string, targetUserId: string) {
    const [ch] = await db.select().from(channels).where(eq(channels.id, channelId)).limit(1);
    if (!ch || ch.type !== "group_dm") {
      throw new NotFoundError("Group DM not found");
    }
    if (ch.ownerId !== actorId) {
      throw new ForbiddenError("Only the group DM owner can add participants");
    }

    const [target] = await db
      .select({ id: userTable.id, isBot: userTable.isBot })
      .from(userTable)
      .where(eq(userTable.id, targetUserId))
      .limit(1);
    if (!target || target.isBot) {
      throw new BadRequestError("Invalid user");
    }

    await db
      .insert(dmRecipients)
      .values({ channelId, userId: targetUserId })
      .onConflictDoNothing();

    gatewayHub.dispatchToUsers(
      [targetUserId],
      "DM_CHANNEL_CREATE",
      ch,
      GatewayIntents.DIRECT_MESSAGES,
    );
  },

  async removeGroupRecipient(channelId: string, actorId: string, targetUserId: string) {
    const [ch] = await db.select().from(channels).where(eq(channels.id, channelId)).limit(1);
    if (!ch || ch.type !== "group_dm") {
      throw new NotFoundError("Group DM not found");
    }
    if (ch.ownerId !== actorId && actorId !== targetUserId) {
      throw new ForbiddenError("Only the group DM owner can remove participants");
    }

    await db
      .delete(dmRecipients)
      .where(and(eq(dmRecipients.channelId, channelId), eq(dmRecipients.userId, targetUserId)));

    gatewayHub.dispatchToUsers(
      [targetUserId],
      "CHANNEL_DELETE",
      { channelId, guildId: null },
      GatewayIntents.DIRECT_MESSAGES,
    );
  },
};
