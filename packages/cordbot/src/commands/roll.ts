import { SlashCommandBuilder, type CordBotClient } from "@cord/bot-sdk";

export function registerRollCommand(bot: CordBotClient) {
  bot.command(
    new SlashCommandBuilder("roll", "Roll a die with a configurable number of sides").addOption(
      "sides",
      "Number of sides (2-1000)",
      false,
    ),
    async (ctx) => {
      const rawSides = Number(ctx.args.sides ?? 6);
      const sides =
        Number.isFinite(rawSides) && rawSides >= 2 && rawSides <= 1000 ? Math.floor(rawSides) : 6;
      const result = Math.floor(Math.random() * sides) + 1;
      await ctx.reply(`🎲 Rolled **${result}** (1–${sides})`);
    },
  );
}
