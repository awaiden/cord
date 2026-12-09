import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("modinfo", "Show server moderation & membership summary"),
  async execute(ctx) {
    const [{ guild }, { members }, { roles }, { channels }] = await Promise.all([
      ctx.rest.getGuild(ctx.guildId),
      ctx.rest.listMembers(ctx.guildId),
      ctx.rest.listRoles(ctx.guildId),
      ctx.rest.listChannels(ctx.guildId),
    ]);

    const botCount = members.filter((m) => m.user.isBot).length;
    const humanCount = members.length - botCount;

    await ctx.reply(
      `🛡️ **${guild.name} — Moderation Summary**\n• **Humans:** ${humanCount}\n• **Bots:** ${botCount}\n• **Roles:** ${roles.length}\n• **Channels:** ${channels.length}`,
    );
  },
} satisfies CommandModule;
