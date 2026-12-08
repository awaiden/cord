import { z } from "zod";
import { createGuildEventSchema, updateGuildEventSchema } from "@cord/shared/schemas";

export const guildParamSchema = z.object({
  guildId: z.string().trim().min(1),
});

export const guildEventParamSchema = z.object({
  guildId: z.string().trim().min(1),
  eventId: z.string().trim().min(1),
});

export { createGuildEventSchema, updateGuildEventSchema };
