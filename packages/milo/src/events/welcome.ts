import type { CordBotClient } from "@cord/bot-sdk";
import type { MiloConfigStore } from "../config";

export default function registerWelcomeEvent(bot: CordBotClient, configStore?: MiloConfigStore) {
  bot.on("GUILD_MEMBER_ADD", async (event) => {
    if (!event.user || event.user.isBot) return;

    const config = configStore ? await configStore.get(event.guildId) : null;
    const { guild } = await bot.rest.getGuild(event.guildId);

    if (config?.autoRoleId) {
      await bot.rest
        .updateMemberRoles(event.guildId, event.user.id, [config.autoRoleId])
        .catch(() => {});
    }

    if (config && !config.welcomeEnabled) {
      return;
    }

    const targetChannelId = config?.welcomeChannelId ?? guild.systemChannelId;
    if (!targetChannelId) return;

    const handle = event.user.username ? `@${event.user.username}` : event.user.name || "friend";
    const template =
      config?.welcomeMessage ??
      `👋 Welcome to **${guild.name}**, ${handle}! Try \`/ping\`, \`/serverinfo\`, \`/poll\`, or \`/help\` to test bot commands.`;

    const formatted = template
      .replaceAll("{user}", handle)
      .replaceAll("{server}", guild.name)
      .replaceAll("{memberCount}", "");

    await bot.rest.sendMessage(targetChannelId, formatted);
  });
}
