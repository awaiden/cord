import { z } from "zod";
import { createMessageSchema, updateMessageSchema } from "@cord/shared/schemas";

export const channelParamSchema = z.object({
  channelId: z.string().trim().min(1),
});

export const messageParamSchema = z.object({
  channelId: z.string().trim().min(1),
  messageId: z.string().trim().min(1),
});

export const reactionParamSchema = z.object({
  channelId: z.string().trim().min(1),
  messageId: z.string().trim().min(1),
  emoji: z.string().trim().min(1).max(32),
});

export const listMessagesQuerySchema = z.object({
  before: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export { createMessageSchema, updateMessageSchema };
