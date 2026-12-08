import { z } from "zod";
import {
  createChannelSchema,
  updateChannelSchema,
  upsertChannelOverwriteSchema,
} from "@cord/shared/schemas";

export const guildIdParamSchema = z.object({
  guildId: z.string().trim().min(1),
});

export const channelIdParamSchema = z.object({
  channelId: z.string().trim().min(1),
});

export const channelOverwriteParamSchema = z.object({
  channelId: z.string().trim().min(1),
  targetId: z.string().trim().min(1),
});

export const readStateBodySchema = z.object({
  lastReadMessageId: z.string().min(1).optional(),
});

export { createChannelSchema, updateChannelSchema, upsertChannelOverwriteSchema };
