import { buildPollPayload, SlashCommandBuilder, type CordBotClient } from "@cord/bot-sdk";

export function registerPollCommand(bot: CordBotClient) {
  bot.command(
    new SlashCommandBuilder("poll", "Create a quick reaction poll")
      .addOption("question", "Poll question", true)
      .addOption("options", "Comma-separated options (up to 5)", false),
    async (ctx) => {
      const poll = buildPollPayload(ctx.args.question, ctx.args.options);
      const message = await ctx.reply(poll.content, { metadata: poll.metadata });
      for (const emoji of poll.reactions) {
        await ctx.react(message.id, emoji);
      }
    },
  );
}
