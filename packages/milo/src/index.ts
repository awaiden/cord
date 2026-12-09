import { resolve } from "node:path";
import { CordBotClient, type CordBotClientOptions, GatewayIntents } from "@cord/bot-sdk";
import { MiloConfigStore } from "./config";
import { loadCommands, loadEvents } from "./loader";

const configStores = new WeakMap<CordBotClient, MiloConfigStore>();

export function getMiloConfigStore(bot: CordBotClient): MiloConfigStore | undefined {
  return configStores.get(bot);
}

export { MiloConfigStore, type MiloGuildConfig } from "./config";
export { startMiloDashboard } from "./dashboard/server";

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

  const configStore = new MiloConfigStore(bot);
  configStores.set(bot, configStore);

  await loadCommands(bot, resolve(import.meta.dirname, "commands"), undefined, (name, fn) => {
    return async (ctx) => {
      if (ctx.guildId) {
        const cfg = await configStore.get(ctx.guildId);
        if (cfg.disabledCommands.includes(name)) {
          await ctx.reply(`⚠️ \`/${name}\` is disabled on this server by an admin.`);
          return;
        }
      }
      await fn(ctx);
    };
  });
  await loadEvents(bot, resolve(import.meta.dirname, "events"), configStore);

  bot.on("READY", () => {
    bot.updatePresence("online", "Type /ping or /help");
  });

  return bot;
}
