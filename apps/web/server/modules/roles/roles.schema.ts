import { z } from "zod";
import { createRoleSchema, reorderRolesSchema, updateRoleSchema } from "@cord/shared/schemas";

export const guildRoleParamSchema = z.object({
  guildId: z.string().trim().min(1),
  roleId: z.string().trim().min(1),
});

export const guildParamSchema = z.object({
  guildId: z.string().trim().min(1),
});

export { createRoleSchema, reorderRolesSchema, updateRoleSchema };
