import type { CordBotClient } from "@cord/bot-sdk";

export default function registerWelcomeEvent(bot: CordBotClient) {
  bot.on("GUILD_MEMBER_ADD", async (event) => {
    if (!event.user || event.user.isBot) return;

    const { guild } = await bot.rest.getGuild(event.guildId);
    if (!guild.systemChannelId) return;

    const handle = event.user.username ? `@${event.user.username}` : event.user.name || "friend";
    await bot.rest.sendMessage(
      guild.systemChannelId,
      `👋 Welcome to **${guild.name}**, ${handle}! Try \`/ping\`, \`/serverinfo\`, \`/poll\`, or \`/help\` to test bot commands.`,
    );
  });
}
