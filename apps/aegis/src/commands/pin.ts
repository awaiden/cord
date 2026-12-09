import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";
import { PermissionFlags } from "@cord/shared/permissions";
import { authorizeModerationAction } from "../permissions";

export default {
  command: new SlashCommandBuilder("pin", "Pin a message in this channel by its ID").addOption(
    "message_id",
    "ID of the message to pin",
    true,
  ),
  async execute(ctx) {
    const auth = await authorizeModerationAction(ctx, PermissionFlags.MANAGE_MESSAGES);
    if (!auth.ok) {
      await ctx.reply(auth.error);
      return;
    }

    const messageId = (ctx.args.message_id ?? "").trim();
    if (!messageId) {
      await ctx.reply("⚠️ Please provide a `message_id` to pin.");
      return;
    }

    await ctx.rest.pinMessage(ctx.channelId, messageId);
    await ctx.reply(`📌 Pinned message \`${messageId}\`.`);
  },
} satisfies CommandModule;
