import { z } from "zod";
import {
  createBotCommandSchema,
  createBotSchema,
  installBotSchema,
  invokeCommandSchema,
  syncBotCommandsSchema,
  updateBotSchema,
} from "@cord/shared/schemas";

export const botIdParamSchema = z.object({
  botId: z.string().trim().min(1),
});

export const botCommandParamSchema = z.object({
  botId: z.string().trim().min(1),
  commandId: z.string().trim().min(1),
});

export const guildIdParamSchema = z.object({
  guildId: z.string().trim().min(1),
});

export const channelIdParamSchema = z.object({
  channelId: z.string().trim().min(1),
});

export const updateBotGuildConfigSchema = z.object({
  config: z.record(z.string(), z.unknown()),
});

export {
  createBotCommandSchema,
  createBotSchema,
  installBotSchema,
  invokeCommandSchema,
  syncBotCommandsSchema,
  updateBotSchema,
};
