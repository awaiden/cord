import { z } from "zod";
import {
  addGroupDmRecipientSchema,
  createDmSchema,
  createGroupDmSchema,
} from "@cord/shared/schemas";

export const dmChannelParamSchema = z.object({
  channelId: z.string().trim().min(1),
});

export const dmRecipientParamSchema = z.object({
  channelId: z.string().trim().min(1),
  userId: z.string().trim().min(1),
});

export { addGroupDmRecipientSchema, createDmSchema, createGroupDmSchema };
