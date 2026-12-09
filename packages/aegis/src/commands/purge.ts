import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";
import { PermissionFlags } from "@cord/shared/permissions";
import { authorizeModerationAction } from "../permissions";

export default {
  command: new SlashCommandBuilder(
    "purge",
    "Delete recent non-pinned messages in this channel",
  ).addOption("count", "Number of messages to delete (1-25, default 5)", false),
  async execute(ctx) {
    const auth = await authorizeModerationAction(ctx, PermissionFlags.MANAGE_MESSAGES);
    if (!auth.ok) {
      await ctx.reply(auth.error);
      return;
    }

    const parsed = Number(ctx.args.count ?? 5);
    const count = Number.isFinite(parsed) ? Math.min(25, Math.max(1, Math.floor(parsed))) : 5;

    const { messages } = await ctx.rest.listMessages(ctx.channelId, { limit: count + 1 });
    const targets = messages
      .filter((m) => !m.pinned && m.id !== ctx.interaction.invocationMessageId)
      .slice(0, count);

    let deleted = 0;
    for (const msg of targets) {
      await ctx.rest.deleteMessage(ctx.channelId, msg.id);
      deleted += 1;
    }

    await ctx.reply(`🧹 Deleted **${deleted}** message(s).`);
  },
} satisfies CommandModule;
