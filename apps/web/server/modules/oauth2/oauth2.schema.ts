import { z } from "zod";
import { DEFAULT_EVERYONE_PERMISSIONS } from "@cord/shared/permissions";

export const authorizeInfoQuerySchema = z.object({
  client_id: z.string().trim().min(1),
  redirect_uri: z.string().trim().url(),
  response_type: z.literal("code").default("code"),
  scope: z.string().trim().min(1).default("identify"),
  state: z.string().max(512).optional(),
  guild_id: z.string().trim().min(1).optional(),
  permissions: z.string().trim().optional(),
});

export const authorizeApproveSchema = z.object({
  client_id: z.string().trim().min(1),
  redirect_uri: z.string().trim().url(),
  scope: z.string().trim().min(1).default("identify"),
  state: z.string().max(512).optional(),
  guild_id: z.string().trim().min(1).optional(),
  permissions: z.string().trim().default(DEFAULT_EVERYONE_PERMISSIONS.toString()),
});

export const tokenExchangeSchema = z.object({
  grant_type: z.literal("authorization_code"),
  code: z.string().trim().min(1),
  client_id: z.string().trim().min(1),
  client_secret: z.string().trim().min(1),
  redirect_uri: z.string().trim().url(),
});
