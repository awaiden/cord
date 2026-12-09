import { resolve } from "node:path";
import { CordBotClient, type CordBotClientOptions, GatewayIntents } from "@cord/bot-sdk";
import { loadCommands, loadEvents } from "./loader";

export const DEV_EVENTBOT_TOKEN = "cord_dev_eventbot_token_for_local_testing";

export const EVENTBOT_DEFAULT_INTENTS =
  GatewayIntents.GUILDS | GatewayIntents.GUILD_MESSAGES | GatewayIntents.GUILD_SCHEDULED_EVENTS;

export type CreateEventBotOptions = Omit<CordBotClientOptions, "intents"> & {
  intents?: number;
};

export async function createEventBot(options: CreateEventBotOptions): Promise<CordBotClient> {
  const bot = new CordBotClient({
    ...options,
    intents: options.intents ?? EVENTBOT_DEFAULT_INTENTS,
    syncCommandsOnReady: options.syncCommandsOnReady ?? true,
  });

  const reminderTimers = new Set<ReturnType<typeof setTimeout>>();

  await loadCommands(bot, resolve(import.meta.dirname, "commands"), { reminderTimers });
  await loadEvents(bot, resolve(import.meta.dirname, "events"));

  const originalDisconnect = bot.disconnect.bind(bot);
  bot.disconnect = () => {
    for (const timer of reminderTimers) {
      clearTimeout(timer);
    }
    reminderTimers.clear();
    originalDisconnect();
  };

  bot.on("READY", () => {
    bot.updatePresence("online", "Tracking events · /events");
  });

  return bot;
}
