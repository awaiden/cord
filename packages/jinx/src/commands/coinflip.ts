import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("coinflip", "Flip a coin (Heads or Tails)"),
  async execute(ctx) {
    const result = Math.random() < 0.5 ? "Heads" : "Tails";
    const msg = await ctx.reply(`🪙 Coin landed on **${result}**!`);
    await ctx.react(msg.id, "🪙");
  },
} satisfies CommandModule;
