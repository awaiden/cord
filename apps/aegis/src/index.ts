import { resolve } from "node:path";
import { CordBotClient, type CordBotClientOptions, GatewayIntents } from "@cord/bot-sdk";
import { loadCommands, loadEvents } from "./loader";

export const DEV_MODBOT_TOKEN = "cord_dev_modbot_token_for_local_testing";

export const MODBOT_DEFAULT_INTENTS =
  GatewayIntents.GUILDS |
  GatewayIntents.GUILD_MEMBERS |
  GatewayIntents.GUILD_MESSAGES |
  GatewayIntents.GUILD_MESSAGE_REACTIONS;

export type CreateModBotOptions = Omit<CordBotClientOptions, "intents"> & {
  intents?: number;
  blockedWords?: string[];
};

export async function createModBot(options: CreateModBotOptions): Promise<CordBotClient> {
  const bot = new CordBotClient({
    ...options,
    intents: options.intents ?? MODBOT_DEFAULT_INTENTS,
    syncCommandsOnReady: options.syncCommandsOnReady ?? true,
  });

  await loadCommands(bot, resolve(import.meta.dirname, "commands"));
  await loadEvents(bot, resolve(import.meta.dirname, "events"), {
    blockedWords: options.blockedWords,
  });

  bot.on("READY", () => {
    bot.updatePresence("online", "Guarding the server · /modhelp");
  });

  return bot;
}
