import { z } from "zod";

export const USERNAME_REGEX = /^[a-z0-9_]{2,32}$/;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_REGEX, "Username must be 2-32 lowercase letters, numbers, or underscores");

export const userStatusSchema = z.enum(["online", "idle", "dnd", "offline"]);

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(64).optional(),
    username: usernameSchema.optional(),
    bio: z.string().trim().max(240).nullable().optional(),
    status: userStatusSchema.optional(),
    customStatus: z.string().trim().max(120).nullable().optional(),
  })
  .refine((v) => Object.values(v).some((val) => val !== undefined), {
    message: "At least one profile field must be provided",
  });

export const createGuildSchema = z.object({
  name: z.string().trim().min(2, "Server name must be at least 2 characters").max(64),
  description: z.string().trim().max(300).optional(),
});

export const updateGuildSchema = z
  .object({
    name: z.string().trim().min(2).max(64).optional(),
    description: z.string().trim().max(300).nullable().optional(),
    systemChannelId: z.string().min(1).nullable().optional(),
  })
  .refine((v) => Object.values(v).some((val) => val !== undefined), {
    message: "At least one guild field must be provided",
  });

export const createRoleSchema = z.object({
  name: z.string().trim().min(1).max(48),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex value like #5865f2")
    .default("#99aab5"),
  permissions: z.string().regex(/^\d+$/).default("0"),
  hoist: z.boolean().default(false),
  mentionable: z.boolean().default(true),
});

export const updateRoleSchema = z
  .object({
    name: z.string().trim().min(1).max(48).optional(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    permissions: z.string().regex(/^\d+$/).optional(),
    hoist: z.boolean().optional(),
    mentionable: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((val) => val !== undefined), {
    message: "At least one role field must be provided",
  });

export const reorderRolesSchema = z.object({
  roleIds: z.array(z.string().min(1)).min(1),
});

export const updateMemberRolesSchema = z.object({
  roleIds: z.array(z.string().min(1)),
});

export const moderationReasonSchema = z.object({
  reason: z.string().trim().max(240).optional(),
});

export const guildChannelTypeSchema = z.enum(["category", "text", "announcement", "voice"]);

export const createChannelSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Channel name is required")
    .max(64),
  type: guildChannelTypeSchema.default("text"),
  parentId: z.string().min(1).nullable().optional(),
  topic: z.string().trim().max(300).nullable().optional(),
});

export const updateChannelSchema = z
  .object({
    name: z.string().trim().min(1).max(64).optional(),
    topic: z.string().trim().max(300).nullable().optional(),
    parentId: z.string().min(1).nullable().optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine((v) => Object.values(v).some((val) => val !== undefined), {
    message: "At least one channel field must be provided",
  });

export const upsertChannelOverwriteSchema = z.object({
  targetType: z.enum(["role", "member"]),
  targetId: z.string().min(1),
  allow: z.string().regex(/^\d+$/).default("0"),
  deny: z.string().regex(/^\d+$/).default("0"),
});

export const createInviteSchema = z.object({
  channelId: z.string().min(1).optional(),
  maxUses: z.number().int().min(1).max(1000).nullable().optional(),
  expiresInHours: z.number().int().min(1).max(720).nullable().optional(),
});

export const createMessageSchema = z
  .object({
    content: z.string().max(4000).default(""),
    replyToId: z.string().min(1).nullable().optional(),
    attachmentIds: z.array(z.string().min(1)).max(5).optional(),
    metadata: z.record(z.string(), z.unknown()).nullable().optional(),
  })
  .refine(
    (v) => v.content.trim().length > 0 || (v.attachmentIds && v.attachmentIds.length > 0),
    { message: "Message must contain text or at least one attachment" },
  );

export const updateMessageSchema = z.object({
  content: z.string().trim().min(1, "Message content cannot be empty").max(4000),
});

export const friendRequestSchema = z.object({
  username: usernameSchema,
});

export const createDmSchema = z.object({
  recipientId: z.string().min(1),
});

export const createGroupDmSchema = z.object({
  name: z.string().trim().min(1).max(64),
  recipientIds: z.array(z.string().min(1)).min(1).max(15),
});

export const addGroupDmRecipientSchema = z.object({
  userId: z.string().min(1),
});

export const createGuildEventSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  channelId: z.string().min(1).nullable().optional(),
  location: z.string().trim().max(120).optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime().nullable().optional(),
});

export const updateGuildEventSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    channelId: z.string().min(1).nullable().optional(),
    location: z.string().trim().max(120).nullable().optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().nullable().optional(),
    status: z.enum(["scheduled", "active", "completed", "canceled"]).optional(),
  })
  .refine((v) => Object.values(v).some((val) => val !== undefined), {
    message: "At least one event field must be provided",
  });

export const createBotSchema = z.object({
  name: z.string().trim().min(2).max(48),
  username: usernameSchema.optional(),
  description: z.string().trim().max(300).optional(),
  intents: z.number().int().min(0).max(255).default(255),
  publicBot: z.boolean().default(true),
});

export const updateBotSchema = z
  .object({
    name: z.string().trim().min(2).max(48).optional(),
    description: z.string().trim().max(300).nullable().optional(),
    intents: z.number().int().min(0).max(255).optional(),
    publicBot: z.boolean().optional(),
    redirectUris: z.array(z.string().url()).max(10).optional(),
    dashboardUrl: z.string().trim().max(300).nullable().optional(),
  })
  .refine((v) => Object.values(v).some((val) => val !== undefined), {
    message: "At least one bot field must be provided",
  });

export const botCommandOptionSchema = z.object({
  name: z.string().trim().min(1).max(32),
  description: z.string().trim().min(1).max(100),
  required: z.boolean().default(false),
});

export const createBotCommandSchema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{1,32}$/, "Command name must be lowercase alphanumeric"),
  description: z.string().trim().min(1).max(100),
  guildId: z.string().min(1).nullable().optional(),
  options: z.array(botCommandOptionSchema).max(10).default([]),
});

export const installBotSchema = z.object({
  guildId: z.string().min(1),
  permissions: z.string().regex(/^\d+$/).default("0"),
});

export const invokeCommandSchema = z.object({
  commandId: z.string().min(1),
  args: z.record(z.string(), z.string()).default({}),
});

export const syncBotCommandsSchema = z.object({
  guildId: z.string().min(1).nullable().optional(),
  commands: z.array(createBotCommandSchema.omit({ guildId: true })).max(50),
});
