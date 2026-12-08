import { SlashCommandBuilder, type CordBotClient } from "@cord/bot-sdk";

export function registerServerInfoCommand(bot: CordBotClient) {
  bot.command(
    new SlashCommandBuilder("serverinfo", "Display live member, channel, role, and event counts"),
    async (ctx) => {
      const [guildDetails, membersRes, channelsRes, rolesRes, eventsRes] = await Promise.all([
        ctx.rest.getGuild(ctx.guildId),
        ctx.rest.listMembers(ctx.guildId),
        ctx.rest.listChannels(ctx.guildId),
        ctx.rest.listRoles(ctx.guildId),
        ctx.rest.listEvents(ctx.guildId),
      ]);

      const guild = guildDetails.guild;
      const content = [
        `🏰 **${guild.name} — Server Info**`,
        guild.description ? `> ${guild.description}` : null,
        `• **Members:** ${membersRes.members.length}`,
        `• **Channels:** ${channelsRes.channels.length}`,
        `• **Roles:** ${rolesRes.roles.length}`,
        `• **Scheduled Events:** ${eventsRes.events.length}`,
      ]
        .filter(Boolean)
        .join("\n");

      await ctx.reply(content);
    },
  );
}
