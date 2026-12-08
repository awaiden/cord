import { and, desc, eq, inArray, isNull, lt } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import { hasPermission, PermissionFlags } from "@cord/shared/permissions";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import {
  channelReadStates,
  channels,
  db,
  messageAttachments,
  messageReactions,
  messages,
  user as userTable,
} from "../../db";
import { gatewayHub } from "../../gateway/runtime";
import { permissionsService } from "../permissions/permissions.service";

export interface HydratedMessage {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  type: "default" | "system" | "slash_command";
  replyToId: string | null;
  pinned: boolean;
  editedAt: Date | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  author: {
    id: string;
    name: string;
    username: string | null;
    image: string | null;
    isBot: boolean;
  };
  attachments: Array<{
    id: string;
    filename: string;
    contentType: string;
    size: number;
    url: string;
  }>;
  reactions: Array<{
    emoji: string;
    count: number;
    me: boolean;
  }>;
  replyTo: {
    id: string;
    content: string;
    author: {
      id: string;
      name: string;
      username: string | null;
      isBot: boolean;
    };
  } | null;
}

export async function hydrateMessages(
  rows: Array<typeof messages.$inferSelect>,
  viewerId: string,
): Promise<HydratedMessage[]> {
  if (rows.length === 0) return [];

  const msgIds = rows.map((r) => r.id);
  const replyIds = Array.from(
    new Set(rows.map((r) => r.replyToId).filter((id): id is string => Boolean(id))),
  );

  const replyRows =
    replyIds.length > 0
      ? await db.select().from(messages).where(inArray(messages.id, replyIds))
      : [];

  const authorIds = Array.from(
    new Set([...rows.map((r) => r.authorId), ...replyRows.map((r) => r.authorId)]),
  );

  const [authors, attachments, reactions] = await Promise.all([
    db
      .select({
        id: userTable.id,
        name: userTable.name,
        username: userTable.username,
        image: userTable.image,
        isBot: userTable.isBot,
      })
      .from(userTable)
      .where(inArray(userTable.id, authorIds)),
    db
      .select({
        id: messageAttachments.id,
        messageId: messageAttachments.messageId,
        filename: messageAttachments.filename,
        contentType: messageAttachments.contentType,
        size: messageAttachments.size,
        url: messageAttachments.url,
      })
      .from(messageAttachments)
      .where(inArray(messageAttachments.messageId, msgIds)),
    db
      .select()
      .from(messageReactions)
      .where(inArray(messageReactions.messageId, msgIds)),
  ]);

  const authorMap = new Map(authors.map((a) => [a.id, a]));
  const replyMap = new Map(replyRows.map((r) => [r.id, r]));

  const attachmentsByMsg = new Map<string, HydratedMessage["attachments"]>();
  for (const att of attachments) {
    if (!att.messageId) continue;
    const list = attachmentsByMsg.get(att.messageId) ?? [];
    list.push({
      id: att.id,
      filename: att.filename,
      contentType: att.contentType,
      size: att.size,
      url: att.url,
    });
    attachmentsByMsg.set(att.messageId, list);
  }

  const reactionsByMsg = new Map<string, Map<string, { count: number; me: boolean }>>();
  for (const rx of reactions) {
    let emojiMap = reactionsByMsg.get(rx.messageId);
    if (!emojiMap) {
      emojiMap = new Map();
      reactionsByMsg.set(rx.messageId, emojiMap);
    }
    const existing = emojiMap.get(rx.emoji) ?? { count: 0, me: false };
    existing.count += 1;
    if (rx.userId === viewerId) existing.me = true;
    emojiMap.set(rx.emoji, existing);
  }

  return rows.map((row) => {
    const author = authorMap.get(row.authorId) ?? {
      id: row.authorId,
      name: "Unknown",
      username: null,
      image: null,
      isBot: false,
    };

    const replyRow = row.replyToId ? replyMap.get(row.replyToId) : undefined;
    const replyAuthor = replyRow ? authorMap.get(replyRow.authorId) : undefined;
    const emojiMap = reactionsByMsg.get(row.id);

    return {
      ...row,
      author,
      attachments: attachmentsByMsg.get(row.id) ?? [],
      reactions: emojiMap
        ? Array.from(emojiMap.entries()).map(([emoji, stats]) => ({
            emoji,
            count: stats.count,
            me: stats.me,
          }))
        : [],
      replyTo: replyRow
        ? {
            id: replyRow.id,
            content: replyRow.content,
            author: {
              id: replyAuthor?.id ?? replyRow.authorId,
              name: replyAuthor?.name ?? "Unknown",
              username: replyAuthor?.username ?? null,
              isBot: replyAuthor?.isBot ?? false,
            },
          }
        : null,
    };
  });
}

export const messagesService = {
  async list(channelId: string, userId: string, options: { before?: string; limit: number }) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.VIEW_CHANNEL,
    );
    if (!hasPermission(access.permissions, PermissionFlags.READ_MESSAGE_HISTORY)) {
      return { messages: [], hasMore: false, nextCursor: null };
    }

    const conditions = [eq(messages.channelId, channelId)];
    if (options.before) {
      conditions.push(lt(messages.id, options.before));
    }

    const rawRows = await db
      .select()
      .from(messages)
      .where(and(...conditions))
      .orderBy(desc(messages.id))
      .limit(options.limit + 1);

    const hasMore = rawRows.length > options.limit;
    const page = hasMore ? rawRows.slice(0, options.limit) : rawRows;
    const chronological = [...page].reverse();
    const hydrated = await hydrateMessages(chronological, userId);

    return {
      messages: hydrated,
      hasMore,
      nextCursor: hasMore ? (chronological[0]?.id ?? null) : null,
    };
  },

  async listPinned(channelId: string, userId: string) {
    await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.VIEW_CHANNEL,
    );
    const rows = await db
      .select()
      .from(messages)
      .where(and(eq(messages.channelId, channelId), eq(messages.pinned, true)))
      .orderBy(desc(messages.id));
    return hydrateMessages(rows, userId);
  },

  async create(
    channelId: string,
    userId: string,
    input: {
      content: string;
      replyToId?: string | null;
      attachmentIds?: string[];
      type?: "default" | "system" | "slash_command";
      metadata?: Record<string, unknown> | null;
    },
  ) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.SEND_MESSAGES,
    );

    if (access.channel.type === "category") {
      throw new BadRequestError("Cannot send messages to a category channel");
    }

    const attachmentIds = input.attachmentIds ?? [];
    if (attachmentIds.length > 0 && !hasPermission(access.permissions, PermissionFlags.ATTACH_FILES)) {
      throw new ForbiddenError("Missing Attach Files permission");
    }

    if (input.replyToId) {
      const [replyTarget] = await db
        .select({ id: messages.id, channelId: messages.channelId })
        .from(messages)
        .where(eq(messages.id, input.replyToId))
        .limit(1);
      if (!replyTarget || replyTarget.channelId !== channelId) {
        throw new BadRequestError("Reply target message not found in this channel");
      }
    }

    if (attachmentIds.length > 0) {
      const found = await db
        .select()
        .from(messageAttachments)
        .where(
          and(
            inArray(messageAttachments.id, attachmentIds),
            eq(messageAttachments.uploaderId, userId),
            isNull(messageAttachments.messageId),
          ),
        );
      if (found.length !== attachmentIds.length) {
        throw new BadRequestError("One or more attachments are invalid or already used");
      }
    }

    const messageId = generateId();
    const [inserted] = await db.transaction(async (tx) => {
      const [msg] = await tx
        .insert(messages)
        .values({
          id: messageId,
          channelId,
          authorId: userId,
          content: input.content,
          type: input.type ?? "default",
          replyToId: input.replyToId ?? null,
          metadata: input.metadata ?? null,
        })
        .returning();

      if (attachmentIds.length > 0) {
        await tx
          .update(messageAttachments)
          .set({ messageId })
          .where(inArray(messageAttachments.id, attachmentIds));
      }

      await tx
        .update(channels)
        .set({ lastMessageId: messageId })
        .where(eq(channels.id, channelId));

      await tx
        .insert(channelReadStates)
        .values({ userId, channelId, lastReadMessageId: messageId, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: [channelReadStates.userId, channelReadStates.channelId],
          set: { lastReadMessageId: messageId, updatedAt: new Date() },
        });

      return [msg];
    });

    if (!inserted) {
      throw new BadRequestError("Failed to create message");
    }

    const [hydrated] = await hydrateMessages([inserted], userId);
    const intent = access.isDm ? GatewayIntents.DIRECT_MESSAGES : GatewayIntents.GUILD_MESSAGES;
    await gatewayHub.dispatchToChannel(channelId, "MESSAGE_CREATE", hydrated, intent);

    return hydrated;
  },

  async update(channelId: string, messageId: string, userId: string, content: string) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.VIEW_CHANNEL,
    );

    const [existing] = await db
      .select()
      .from(messages)
      .where(and(eq(messages.id, messageId), eq(messages.channelId, channelId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Message not found");
    }
    if (existing.authorId !== userId) {
      throw new ForbiddenError("You can only edit your own messages");
    }

    const [updated] = await db
      .update(messages)
      .set({ content, editedAt: new Date() })
      .where(eq(messages.id, messageId))
      .returning();

    if (!updated) {
      throw new NotFoundError("Message not found");
    }

    const [hydrated] = await hydrateMessages([updated], userId);
    const intent = access.isDm ? GatewayIntents.DIRECT_MESSAGES : GatewayIntents.GUILD_MESSAGES;
    await gatewayHub.dispatchToChannel(channelId, "MESSAGE_UPDATE", hydrated, intent);

    return hydrated;
  },

  async remove(channelId: string, messageId: string, userId: string) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.VIEW_CHANNEL,
    );

    const [existing] = await db
      .select()
      .from(messages)
      .where(and(eq(messages.id, messageId), eq(messages.channelId, channelId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Message not found");
    }

    const canManage = hasPermission(access.permissions, PermissionFlags.MANAGE_MESSAGES);
    if (existing.authorId !== userId && !canManage) {
      throw new ForbiddenError("Missing Manage Messages permission");
    }

    await db.delete(messages).where(eq(messages.id, messageId));

    const intent = access.isDm ? GatewayIntents.DIRECT_MESSAGES : GatewayIntents.GUILD_MESSAGES;
    await gatewayHub.dispatchToChannel(
      channelId,
      "MESSAGE_DELETE",
      { id: messageId, channelId, guildId: access.channel.guildId },
      intent,
    );
  },

  async setPinned(channelId: string, messageId: string, userId: string, pinned: boolean) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.MANAGE_MESSAGES,
    );

    const [updated] = await db
      .update(messages)
      .set({ pinned })
      .where(and(eq(messages.id, messageId), eq(messages.channelId, channelId)))
      .returning();

    if (!updated) {
      throw new NotFoundError("Message not found");
    }

    const [hydrated] = await hydrateMessages([updated], userId);
    const intent = access.isDm ? GatewayIntents.DIRECT_MESSAGES : GatewayIntents.GUILD_MESSAGES;
    await gatewayHub.dispatchToChannel(channelId, "MESSAGE_UPDATE", hydrated, intent);

    return hydrated;
  },

  async addReaction(channelId: string, messageId: string, userId: string, emoji: string) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.ADD_REACTIONS,
    );

    const [msg] = await db
      .select({ id: messages.id })
      .from(messages)
      .where(and(eq(messages.id, messageId), eq(messages.channelId, channelId)))
      .limit(1);
    if (!msg) {
      throw new NotFoundError("Message not found");
    }

    await db
      .insert(messageReactions)
      .values({ messageId, userId, emoji })
      .onConflictDoNothing();

    const intent = access.isDm
      ? GatewayIntents.DIRECT_MESSAGES
      : GatewayIntents.GUILD_MESSAGE_REACTIONS;
    await gatewayHub.dispatchToChannel(
      channelId,
      "MESSAGE_REACTION_ADD",
      { channelId, messageId, userId, emoji, guildId: access.channel.guildId },
      intent,
    );
  },

  async removeReaction(channelId: string, messageId: string, userId: string, emoji: string) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.VIEW_CHANNEL,
    );

    await db
      .delete(messageReactions)
      .where(
        and(
          eq(messageReactions.messageId, messageId),
          eq(messageReactions.userId, userId),
          eq(messageReactions.emoji, emoji),
        ),
      );

    const intent = access.isDm
      ? GatewayIntents.DIRECT_MESSAGES
      : GatewayIntents.GUILD_MESSAGE_REACTIONS;
    await gatewayHub.dispatchToChannel(
      channelId,
      "MESSAGE_REACTION_REMOVE",
      { channelId, messageId, userId, emoji, guildId: access.channel.guildId },
      intent,
    );
  },

  async triggerTyping(channelId: string, userId: string) {
    const access = await permissionsService.assertChannelPermission(
      channelId,
      userId,
      PermissionFlags.SEND_MESSAGES,
    );

    const [u] = await db
      .select({ id: userTable.id, username: userTable.username, name: userTable.name })
      .from(userTable)
      .where(eq(userTable.id, userId))
      .limit(1);

    const intent = access.isDm ? GatewayIntents.DIRECT_MESSAGES : GatewayIntents.GUILD_MESSAGES;
    await gatewayHub.dispatchToChannel(
      channelId,
      "TYPING_START",
      {
        channelId,
        guildId: access.channel.guildId,
        userId,
        username: u?.username ?? null,
        name: u?.name ?? "User",
        timestamp: Date.now(),
      },
      intent,
    );
  },
};
