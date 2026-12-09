import { resolve } from "node:path";
import { CordBotClient, type CordBotClientOptions, GatewayIntents } from "@cord/bot-sdk";
import { loadCommands, loadEvents } from "./loader";

export const DEV_CORDBOT_TOKEN = "cord_dev_bot_token_for_local_testing";

export const CORDBOT_DEFAULT_INTENTS =
  GatewayIntents.GUILDS |
  GatewayIntents.GUILD_MEMBERS |
  GatewayIntents.GUILD_MESSAGES |
  GatewayIntents.GUILD_MESSAGE_REACTIONS |
  GatewayIntents.GUILD_SCHEDULED_EVENTS;

export type CreateCordBotOptions = Omit<CordBotClientOptions, "intents"> & {
  intents?: number;
};

export async function createCordBot(options: CreateCordBotOptions): Promise<CordBotClient> {
  const bot = new CordBotClient({
    ...options,
    intents: options.intents ?? CORDBOT_DEFAULT_INTENTS,
    syncCommandsOnReady: options.syncCommandsOnReady ?? true,
  });

  await loadCommands(bot, resolve(import.meta.dirname, "commands"));
  await loadEvents(bot, resolve(import.meta.dirname, "events"));

  bot.on("READY", () => {
    bot.updatePresence("online", "Type /ping or /help");
  });

  return bot;
}
