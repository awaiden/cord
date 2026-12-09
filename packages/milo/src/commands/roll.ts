import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("roll", "Roll a random dice number (default 6 sides)").addOption(
    "sides",
    "Number of sides (2-1000)",
    false,
  ),
  async execute(ctx) {
    const raw = Number(ctx.args.sides ?? 6);
    const sides = Number.isFinite(raw) ? Math.min(1000, Math.max(2, Math.floor(raw))) : 6;
    const roll = Math.floor(Math.random() * sides) + 1;
    await ctx.reply(`🎲 Rolled **${roll}** (1–${sides})`);
  },
} satisfies CommandModule;
