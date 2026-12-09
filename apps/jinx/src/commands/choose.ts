import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder(
    "choose",
    "Pick a random choice from comma-separated options",
  ).addOption("options", "Comma-separated options (at least 2)", true),
  async execute(ctx) {
    const choices = (ctx.args.options ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (choices.length < 2) {
      await ctx.reply("⚠️ Provide at least 2 comma-separated options, e.g. `Pizza, Tacos, Sushi`.");
      return;
    }

    const picked = choices[Math.floor(Math.random() * choices.length)] ?? choices[0]!;
    await ctx.reply(`🎯 I choose **${picked}**!`);
  },
} satisfies CommandModule;
