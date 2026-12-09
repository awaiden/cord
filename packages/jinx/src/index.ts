import { resolve } from "node:path";
import { CordBotClient, type CordBotClientOptions, GatewayIntents } from "@cord/bot-sdk";
import { loadCommands } from "./loader";

export const DEV_FUNBOT_TOKEN = "cord_dev_funbot_token_for_local_testing";

export const FUNBOT_DEFAULT_INTENTS =
  GatewayIntents.GUILDS | GatewayIntents.GUILD_MESSAGES | GatewayIntents.GUILD_MESSAGE_REACTIONS;

export type CreateFunBotOptions = Omit<CordBotClientOptions, "intents"> & {
  intents?: number;
};

export async function createFunBot(options: CreateFunBotOptions): Promise<CordBotClient> {
  const bot = new CordBotClient({
    ...options,
    intents: options.intents ?? FUNBOT_DEFAULT_INTENTS,
    syncCommandsOnReady: options.syncCommandsOnReady ?? true,
  });

  await loadCommands(bot, resolve(import.meta.dirname, "commands"));

  bot.on("READY", () => {
    bot.updatePresence("online", "Play /trivia or /8ball");
  });

  return bot;
}
