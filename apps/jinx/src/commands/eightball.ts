import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

const EIGHT_BALL_ANSWERS = [
  "It is certain.",
  "Without a doubt.",
  "You may rely on it.",
  "Yes — definitely.",
  "Most likely.",
  "Outlook good.",
  "Reply hazy, try again.",
  "Ask again later.",
  "Better not tell you now.",
  "Don't count on it.",
  "My sources say no.",
  "Very doubtful.",
] as const;

export default {
  command: new SlashCommandBuilder("8ball", "Ask the Magic 8-Ball a yes/no question").addOption(
    "question",
    "Your question",
    true,
  ),
  async execute(ctx) {
    const question = (ctx.args.question ?? "").trim();
    if (!question) {
      await ctx.reply("🎱 Ask a question first!");
      return;
    }

    const answer =
      EIGHT_BALL_ANSWERS[Math.floor(Math.random() * EIGHT_BALL_ANSWERS.length)] ??
      EIGHT_BALL_ANSWERS[0];
    await ctx.reply(`🎱 **Q:** ${question}\n**A:** ${answer}`);
  },
} satisfies CommandModule;
