import { z } from "zod";
import {
  createGuildSchema,
  moderationReasonSchema,
  updateGuildSchema,
  updateMemberRolesSchema,
} from "@cord/shared/schemas";

export const guildIdParamSchema = z.object({
  guildId: z.string().trim().min(1),
});

export const guildMemberParamSchema = z.object({
  guildId: z.string().trim().min(1),
  userId: z.string().trim().min(1),
});

export {
  createGuildSchema,
  moderationReasonSchema,
  updateGuildSchema,
  updateMemberRolesSchema,
};
