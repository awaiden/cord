import type { CordBotClient } from "@cord/bot-sdk";

export default function registerEventAnnounceEvent(bot: CordBotClient) {
  bot.on("GUILD_EVENT_CREATE", async ({ guildId, event }) => {
    const { guild } = await bot.rest.getGuild(guildId);
    if (!guild.systemChannelId) return;

    const when = new Date(event.startsAt).toISOString().replace("T", " ").slice(0, 16) + " UTC";
    const loc = event.location ? ` at **${event.location}**` : "";
    await bot.rest.sendMessage(
      guild.systemChannelId,
      `📣 New event scheduled in **${guild.name}**: **${event.name}** (${when}${loc}).`,
    );
  });
}
