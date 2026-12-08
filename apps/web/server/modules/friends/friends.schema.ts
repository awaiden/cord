import { z } from "zod";
import { friendRequestSchema } from "@cord/shared/schemas";

export const friendshipIdParamSchema = z.object({
  friendshipId: z.string().trim().min(1),
});

export const blockUserParamSchema = z.object({
  userId: z.string().trim().min(1),
});

export { friendRequestSchema };
