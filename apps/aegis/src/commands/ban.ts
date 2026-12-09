import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";
import { PermissionFlags } from "@cord/shared/permissions";
import { authorizeModerationAction } from "../permissions";

export default {
  command: new SlashCommandBuilder("ban", "Ban a member from this server")
    .addOption("username", "Member username (with or without @)", true)
    .addOption("reason", "Optional reason for the ban", false),
  async execute(ctx) {
    const auth = await authorizeModerationAction(
      ctx,
      PermissionFlags.BAN_MEMBERS,
      ctx.args.username ?? "",
    );
    if (!auth.ok) {
      await ctx.reply(auth.error);
      return;
    }

    const reason = ctx.args.reason?.trim();
    await ctx.rest.banMember(ctx.guildId, auth.target.userId, reason);
    await ctx.reply(
      `🔨 Banned **@${auth.target.user.username ?? auth.target.user.name}**${reason ? ` — Reason: ${reason}` : "."}`,
    );
  },
} satisfies CommandModule;
