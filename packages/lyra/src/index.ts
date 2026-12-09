import { resolve } from "node:path";
import { CordBotClient, type CordBotClientOptions, GatewayIntents } from "@cord/bot-sdk";
import { loadCommands } from "./loader";
import { MusicManager } from "./player";

export const DEV_MUSICBOT_TOKEN = "cord_dev_musicbot_token_for_local_testing";

export const MUSICBOT_DEFAULT_INTENTS =
  GatewayIntents.GUILDS | GatewayIntents.GUILD_MESSAGES | GatewayIntents.GUILD_VOICE_STATES;

export type CreateMusicBotOptions = Omit<CordBotClientOptions, "intents"> & {
  intents?: number;
};

export async function createMusicBot(options: CreateMusicBotOptions): Promise<CordBotClient> {
  const bot = new CordBotClient({
    ...options,
    intents: options.intents ?? MUSICBOT_DEFAULT_INTENTS,
    syncCommandsOnReady: options.syncCommandsOnReady ?? true,
  });

  const manager = new MusicManager(bot);
  await loadCommands(bot, resolve(import.meta.dirname, "commands"), manager);

  bot.on("READY", () => {
    bot.updatePresence("online", "Listening · /play lofi");
  });

  return bot;
}

export { GuildMusicPlayer, MusicManager } from "./player";
export { resolveTrack } from "./resolver";
export { BUILTIN_STATIONS, findStation } from "./stations";