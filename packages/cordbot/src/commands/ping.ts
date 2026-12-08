import { SlashCommandBuilder, type CordBotClient } from "@cord/bot-sdk";

export function registerPingCommand(bot: CordBotClient) {
  bot.command(
    new SlashCommandBuilder("ping", "Check CordBot responsiveness and API latency"),
    async (ctx) => {
      const started = performance.now();
      await ctx.rest.getMe();
      const latencyMs = Math.max(1, Math.round(performance.now() - started));
      await ctx.reply(`Pong! Gateway operational — API round-trip ~${latencyMs}ms.`);
    },
  );
}
