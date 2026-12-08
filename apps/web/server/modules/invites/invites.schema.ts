import { z } from "zod";
import { createInviteSchema } from "@cord/shared/schemas";

export const guildIdParamSchema = z.object({
  guildId: z.string().trim().min(1),
});

export const inviteCodeParamSchema = z.object({
  code: z.string().trim().min(1),
});

export { createInviteSchema };
