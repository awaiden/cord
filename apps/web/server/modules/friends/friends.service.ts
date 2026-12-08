import { and, eq, inArray, or } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import { db, friendships, user as userTable } from "../../db";
import { gatewayHub } from "../../gateway/runtime";

export const friendsService = {
  async list(userId: string) {
    const rows = await db
      .select()
      .from(friendships)
      .where(or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId)));

    if (rows.length === 0) {
      return { friends: [], incoming: [], outgoing: [], blocked: [] };
    }

    const peerIds = Array.from(
      new Set(rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId))),
    );

    const peers = await db
      .select({
        id: userTable.id,
        name: userTable.name,
        username: userTable.username,
        image: userTable.image,
        isBot: userTable.isBot,
        bio: userTable.bio,
        status: userTable.status,
        customStatus: userTable.customStatus,
      })
      .from(userTable)
      .where(inArray(userTable.id, peerIds));

    const peerMap = new Map(peers.map((p) => [p.id, p]));
    const presences = gatewayHub.getPresenceMap(peerIds);

    const friends = [];
    const incoming = [];
    const outgoing = [];
    const blocked = [];

    for (const row of rows) {
      const peerId = row.requesterId === userId ? row.addresseeId : row.requesterId;
      const peer = peerMap.get(peerId);
      if (!peer) continue;
      const item = {
        id: row.id,
        status: row.status,
        createdAt: row.createdAt,
        user: {
          ...peer,
          liveStatus: presences[peer.id] ?? "offline",
        },
      };

      if (row.status === "accepted") {
        friends.push(item);
      } else if (row.status === "pending") {
        if (row.addresseeId === userId) incoming.push(item);
        else outgoing.push(item);
      } else if (row.status === "blocked" && row.requesterId === userId) {
        blocked.push(item);
      }
    }

    return { friends, incoming, outgoing, blocked };
  },

  async sendRequest(userId: string, username: string) {
    const [target] = await db
      .select()
      .from(userTable)
      .where(eq(userTable.username, username))
      .limit(1);

    if (!target) {
      throw new NotFoundError(`No user found with @${username}`);
    }
    if (target.id === userId) {
      throw new BadRequestError("Cannot send a friend request to yourself");
    }
    if (target.isBot) {
      throw new BadRequestError("Cannot add a bot as a friend");
    }

    const existing = await db
      .select()
      .from(friendships)
      .where(
        or(
          and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, target.id)),
          and(eq(friendships.requesterId, target.id), eq(friendships.addresseeId, userId)),
        ),
      );

    for (const row of existing) {
      if (row.status === "blocked") {
        throw new ForbiddenError("Unable to send friend request due to a block");
      }
      if (row.status === "accepted") {
        throw new BadRequestError("You are already friends with this user");
      }
      if (row.status === "pending" && row.requesterId === userId) {
        throw new BadRequestError("Friend request already sent");
      }
      if (row.status === "pending" && row.requesterId === target.id) {
        const [accepted] = await db
          .update(friendships)
          .set({ status: "accepted" })
          .where(eq(friendships.id, row.id))
          .returning();
        gatewayHub.dispatchToUsers(
          [userId, target.id],
          "FRIEND_UPDATE",
          { action: "accepted", friendshipId: row.id },
          GatewayIntents.DIRECT_MESSAGES,
        );
        return accepted;
      }
    }

    const [created] = await db
      .insert(friendships)
      .values({
        id: generateId(),
        requesterId: userId,
        addresseeId: target.id,
        status: "pending",
      })
      .returning();

    gatewayHub.dispatchToUsers(
      [userId, target.id],
      "FRIEND_UPDATE",
      { action: "requested", friendshipId: created?.id },
      GatewayIntents.DIRECT_MESSAGES,
    );

    return created;
  },

  async acceptRequest(userId: string, friendshipId: string) {
    const [row] = await db
      .select()
      .from(friendships)
      .where(eq(friendships.id, friendshipId))
      .limit(1);

    if (!row) {
      throw new NotFoundError("Friend request not found");
    }
    if (row.addresseeId !== userId || row.status !== "pending") {
      throw new ForbiddenError("Only the recipient can accept a pending friend request");
    }

    const [updated] = await db
      .update(friendships)
      .set({ status: "accepted" })
      .where(eq(friendships.id, friendshipId))
      .returning();

    gatewayHub.dispatchToUsers(
      [row.requesterId, row.addresseeId],
      "FRIEND_UPDATE",
      { action: "accepted", friendshipId },
      GatewayIntents.DIRECT_MESSAGES,
    );

    return updated;
  },

  async remove(userId: string, friendshipId: string) {
    const [row] = await db
      .select()
      .from(friendships)
      .where(eq(friendships.id, friendshipId))
      .limit(1);

    if (!row) {
      throw new NotFoundError("Friendship not found");
    }
    if (row.requesterId !== userId && row.addresseeId !== userId) {
      throw new ForbiddenError("Forbidden");
    }
    if (row.status === "blocked" && row.requesterId !== userId) {
      throw new ForbiddenError("Cannot remove a block placed by another user");
    }

    await db.delete(friendships).where(eq(friendships.id, friendshipId));

    gatewayHub.dispatchToUsers(
      [row.requesterId, row.addresseeId],
      "FRIEND_UPDATE",
      { action: "removed", friendshipId },
      GatewayIntents.DIRECT_MESSAGES,
    );
  },

  async blockUser(userId: string, targetUserId: string) {
    if (userId === targetUserId) {
      throw new BadRequestError("Cannot block yourself");
    }

    const [target] = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(userTable.id, targetUserId))
      .limit(1);
    if (!target) {
      throw new NotFoundError("User not found");
    }

    const blocked = await db.transaction(async (tx) => {
      await tx
        .delete(friendships)
        .where(
          or(
            and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, targetUserId)),
            and(
              eq(friendships.requesterId, targetUserId),
              eq(friendships.addresseeId, userId),
              inArray(friendships.status, ["pending", "accepted"]),
            ),
          ),
        );

      const [row] = await tx
        .insert(friendships)
        .values({
          id: generateId(),
          requesterId: userId,
          addresseeId: targetUserId,
          status: "blocked",
        })
        .returning();
      return row;
    });

    gatewayHub.dispatchToUsers(
      [userId, targetUserId],
      "FRIEND_UPDATE",
      { action: "blocked", userId: targetUserId },
      GatewayIntents.DIRECT_MESSAGES,
    );

    return blocked;
  },

  async unblockUser(userId: string, targetUserId: string) {
    const [deleted] = await db
      .delete(friendships)
      .where(
        and(
          eq(friendships.requesterId, userId),
          eq(friendships.addresseeId, targetUserId),
          eq(friendships.status, "blocked"),
        ),
      )
      .returning();

    if (!deleted) {
      throw new NotFoundError("User is not blocked");
    }

    gatewayHub.dispatchToUsers(
      [userId],
      "FRIEND_UPDATE",
      { action: "unblocked", userId: targetUserId },
      GatewayIntents.DIRECT_MESSAGES,
    );
  },
};
