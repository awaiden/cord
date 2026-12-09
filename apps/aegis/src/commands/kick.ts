import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";
import { PermissionFlags } from "@cord/shared/permissions";
import { authorizeModerationAction } from "../permissions";

export default {
  command: new SlashCommandBuilder("kick", "Kick a member from this server")
    .addOption("username", "Member username (with or without @)", true)
    .addOption("reason", "Optional reason for the kick", false),
  async execute(ctx) {
    const auth = await authorizeModerationAction(
      ctx,
      PermissionFlags.KICK_MEMBERS,
      ctx.args.username ?? "",
    );
    if (!auth.ok) {
      await ctx.reply(auth.error);
      return;
    }

    await ctx.rest.kickMember(ctx.guildId, auth.target.userId);
    const reason = ctx.args.reason?.trim();
    await ctx.reply(
      `👢 Kicked **@${auth.target.user.username ?? auth.target.user.name}**${reason ? ` — Reason: ${reason}` : "."}`,
    );
  },
} satisfies CommandModule;
