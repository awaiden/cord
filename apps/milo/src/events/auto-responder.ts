import type { CordBotClient } from "@cord/bot-sdk";
import type { MiloConfigStore } from "../config";

export default function registerAutoResponder(bot: CordBotClient, configStore?: MiloConfigStore) {
  if (!configStore) return;

  bot.on("MESSAGE_CREATE", async (msg) => {
    if (!msg.channelId || msg.author?.isBot) return;

    const content = msg.content.trim().toLowerCase();
    if (!content) return;

    const { channel } = await bot.rest
      .request<{ channel: { guildId?: string | null } }>(
        `/api/channels/${encodeURIComponent(msg.channelId)}`,
      )
      .catch(() => ({ channel: null }));
    if (!channel?.guildId) return;

    const config = await configStore.get(channel.guildId);
    if (config.autoResponders.length === 0) return;

    for (const rule of config.autoResponders) {
      const trigger = rule.trigger.toLowerCase();
      const matched =
        rule.matchType === "exact" ? content === trigger : content.includes(trigger);
      if (matched) {
        await bot.rest
          .sendMessage(msg.channelId, { content: rule.response, replyToId: msg.id })
          .catch(() => {});
        return;
      }
    }
  });
}
