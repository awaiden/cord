import { CordBotClient, type CordBotClientOptions, GatewayIntents } from "@cord/bot-sdk";
import { registerHelpCommand } from "./commands/help";
import { registerPingCommand } from "./commands/ping";
import { registerPollCommand } from "./commands/poll";
import { registerRollCommand } from "./commands/roll";
import { registerServerInfoCommand } from "./commands/serverinfo";
import { registerWelcomeEvent } from "./events/welcome";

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

export function createCordBot(options: CreateCordBotOptions): CordBotClient {
  const bot = new CordBotClient({
    ...options,
    intents: options.intents ?? CORDBOT_DEFAULT_INTENTS,
    syncCommandsOnReady: options.syncCommandsOnReady ?? true,
  });

  registerPingCommand(bot);
  registerRollCommand(bot);
  registerPollCommand(bot);
  registerServerInfoCommand(bot);
  registerHelpCommand(bot);
  registerWelcomeEvent(bot);

  bot.on("READY", () => {
    bot.updatePresence("online", "Type /ping or /help");
  });

  return bot;
}
