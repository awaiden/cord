import { z } from "zod";
import { updateProfileSchema } from "@cord/shared/schemas";

export const userRoleSchema = z.enum(["user", "admin"]);

export const userIdParamSchema = z.object({
  id: z.string().trim().min(1, "User ID is required"),
});

export const updateUserRoleSchema = z.object({
  role: userRoleSchema,
});

export const userSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(64),
});

export { updateProfileSchema };

export type UserRoleInput = z.infer<typeof userRoleSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
