import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("serverinfo", "Show summary statistics for this server"),
  async execute(ctx) {
    const [{ guild }, { members }, { channels }, { roles }, { events }] = await Promise.all([
      ctx.rest.getGuild(ctx.guildId),
      ctx.rest.listMembers(ctx.guildId),
      ctx.rest.listChannels(ctx.guildId),
      ctx.rest.listRoles(ctx.guildId),
      ctx.rest.listEvents(ctx.guildId),
    ]);

    await ctx.reply(
      `🏠 **${guild.name} — Server Info**\n• **Members:** ${members.length}\n• **Channels:** ${channels.length}\n• **Roles:** ${roles.length}\n• **Events:** ${events.length}`,
    );
  },
} satisfies CommandModule;
