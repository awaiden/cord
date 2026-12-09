import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export * from "./auth-schema";

export const guilds = pgTable("guilds", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  iconUrl: text("icon_url"),
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  systemChannelId: text("system_channel_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const guildMembers = pgTable(
  "guild_members",
  {
    guildId: text("guild_id")
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    nickname: text("nickname"),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.userId] }),
    index("guild_members_user_idx").on(table.userId),
  ],
);

export const guildBans = pgTable(
  "guild_bans",
  {
    guildId: text("guild_id")
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: text("reason"),
    bannedById: text("banned_by_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.userId] })],
);

export const roles = pgTable(
  "roles",
  {
    id: text("id").primaryKey(),
    guildId: text("guild_id")
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").default("#99aab5").notNull(),
    position: integer("position").default(0).notNull(),
    permissions: text("permissions").default("0").notNull(),
    hoist: boolean("hoist").default(false).notNull(),
    mentionable: boolean("mentionable").default(true).notNull(),
    isEveryone: boolean("is_everyone").default(false).notNull(),
    managedBotId: text("managed_bot_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("roles_guild_idx").on(table.guildId)],
);

export const memberRoles = pgTable(
  "member_roles",
  {
    guildId: text("guild_id")
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.userId, table.roleId] })],
);

export const channels = pgTable(
  "channels",
  {
    id: text("id").primaryKey(),
    guildId: text("guild_id").references(() => guilds.id, { onDelete: "cascade" }),
    parentId: text("parent_id").references((): AnyPgColumn => channels.id, {
      onDelete: "set null",
    }),
    type: text("type")
      .$type<"category" | "text" | "announcement" | "voice" | "dm" | "group_dm">()
      .notNull(),
    name: text("name").notNull(),
    topic: text("topic"),
    position: integer("position").default(0).notNull(),
    ownerId: text("owner_id").references(() => user.id, { onDelete: "set null" }),
    lastMessageId: text("last_message_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("channels_guild_idx").on(table.guildId)],
);

export const channelPermissionOverwrites = pgTable(
  "channel_permission_overwrites",
  {
    id: text("id").primaryKey(),
    channelId: text("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    targetType: text("target_type").$type<"role" | "member">().notNull(),
    targetId: text("target_id").notNull(),
    allow: text("allow").default("0").notNull(),
    deny: text("deny").default("0").notNull(),
  },
  (table) => [
    uniqueIndex("channel_overwrites_target_idx").on(
      table.channelId,
      table.targetType,
      table.targetId,
    ),
  ],
);

export const dmRecipients = pgTable(
  "dm_recipients",
  {
    channelId: text("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.channelId, table.userId] }),
    index("dm_recipients_user_idx").on(table.userId),
  ],
);

export const guildInvites = pgTable(
  "guild_invites",
  {
    code: text("code").primaryKey(),
    guildId: text("guild_id")
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    channelId: text("channel_id").references(() => channels.id, { onDelete: "set null" }),
    creatorId: text("creator_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    maxUses: integer("max_uses"),
    uses: integer("uses").default(0).notNull(),
    expiresAt: timestamp("expires_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("guild_invites_guild_idx").on(table.guildId)],
);

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    channelId: text("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    type: text("type").$type<"default" | "system" | "slash_command">().default("default").notNull(),
    replyToId: text("reply_to_id").references((): AnyPgColumn => messages.id, {
      onDelete: "set null",
    }),
    pinned: boolean("pinned").default(false).notNull(),
    editedAt: timestamp("edited_at"),
    metadata: jsonb("metadata").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("messages_channel_id_idx").on(table.channelId, table.id)],
);

export const messageAttachments = pgTable(
  "message_attachments",
  {
    id: text("id").primaryKey(),
    messageId: text("message_id").references(() => messages.id, { onDelete: "cascade" }),
    uploaderId: text("uploader_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    storagePath: text("storage_path").notNull(),
    url: text("url").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("message_attachments_message_idx").on(table.messageId)],
);

export const messageReactions = pgTable(
  "message_reactions",
  {
    messageId: text("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.messageId, table.userId, table.emoji] })],
);

export const channelReadStates = pgTable(
  "channel_read_states",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    channelId: text("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    lastReadMessageId: text("last_read_message_id"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.channelId] })],
);

export const friendships = pgTable(
  "friendships",
  {
    id: text("id").primaryKey(),
    requesterId: text("requester_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    addresseeId: text("addressee_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status").$type<"pending" | "accepted" | "blocked">().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [uniqueIndex("friendships_pair_idx").on(table.requesterId, table.addresseeId)],
);

export const guildEvents = pgTable(
  "guild_events",
  {
    id: text("id").primaryKey(),
    guildId: text("guild_id")
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    channelId: text("channel_id").references(() => channels.id, { onDelete: "set null" }),
    creatorId: text("creator_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    location: text("location"),
    startsAt: timestamp("starts_at").notNull(),
    endsAt: timestamp("ends_at"),
    status: text("status")
      .$type<"scheduled" | "active" | "completed" | "canceled">()
      .default("scheduled")
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("guild_events_guild_idx").on(table.guildId)],
);

export const guildEventRsvps = pgTable(
  "guild_event_rsvps",
  {
    eventId: text("event_id")
      .notNull()
      .references(() => guildEvents.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.eventId, table.userId] })],
);

export const botApplications = pgTable("bot_applications", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  botUserId: text("bot_user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  tokenPrefix: text("token_prefix").notNull(),
  intents: integer("intents").default(127).notNull(),
  publicBot: boolean("public_bot").default(true).notNull(),
  oauthClientSecretHash: text("oauth_client_secret_hash"),
  oauthClientSecretPrefix: text("oauth_client_secret_prefix"),
  redirectUris: jsonb("redirect_uris").$type<string[]>().default([]).notNull(),
  dashboardUrl: text("dashboard_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const oauthAuthorizationCodes = pgTable("oauth_authorization_codes", {
  code: text("code").primaryKey(),
  clientId: text("client_id")
    .notNull()
    .references(() => botApplications.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  redirectUri: text("redirect_uri").notNull(),
  scope: text("scope").notNull(),
  guildId: text("guild_id"),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const oauthAccessTokens = pgTable("oauth_access_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  clientId: text("client_id")
    .notNull()
    .references(() => botApplications.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  scope: text("scope").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const botGuildConfigs = pgTable(
  "bot_guild_configs",
  {
    botApplicationId: text("bot_application_id")
      .notNull()
      .references(() => botApplications.id, { onDelete: "cascade" }),
    guildId: text("guild_id")
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    config: jsonb("config").$type<Record<string, unknown>>().default({}).notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.botApplicationId, table.guildId] })],
);

export const botCommands = pgTable(
  "bot_commands",
  {
    id: text("id").primaryKey(),
    botApplicationId: text("bot_application_id")
      .notNull()
      .references(() => botApplications.id, { onDelete: "cascade" }),
    guildId: text("guild_id").references(() => guilds.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull(),
    optionsSchema: jsonb("options_schema")
      .$type<Array<{ name: string; description: string; required?: boolean }>>()
      .default([])
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("bot_commands_bot_idx").on(table.botApplicationId)],
);
