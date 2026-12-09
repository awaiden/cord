import { SlashCommandBuilder, type CordBotClient } from "@cord/bot-sdk";
import type { CommandModuleExport } from "../loader";

export interface EventBotContext {
  reminderTimers: Set<ReturnType<typeof setTimeout>>;
}

const remindCommand: CommandModuleExport<EventBotContext> = (_bot: CordBotClient, context) => ({
  command: new SlashCommandBuilder("remind", "Set a channel reminder after a delay")
    .addOption("minutes", "Minutes until reminder (0.01-1440)", true)
    .addOption("message", "Reminder text", true),
  async execute(ctx) {
    const minutes = Number(ctx.args.minutes);
    const text = (ctx.args.message ?? "").trim();

    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 1440) {
      await ctx.reply("⚠️ Please provide `minutes` between `0.01` and `1440`.");
      return;
    }
    if (!text) {
      await ctx.reply("⚠️ Please provide a reminder `message`.");
      return;
    }

    const handle = ctx.user.username ? `@${ctx.user.username}` : ctx.user.name;
    await ctx.reply(`⏰ Got it ${handle}! I'll remind you in **${minutes}m**: "${text}"`);

    const timer = setTimeout(() => {
      context.reminderTimers.delete(timer);
      void ctx.send(`⏰ Reminder for **${handle}**: ${text}`).catch(() => {});
    }, Math.max(10, Math.round(minutes * 60_000)));
    context.reminderTimers.add(timer);
  },
});

export default remindCommand;
