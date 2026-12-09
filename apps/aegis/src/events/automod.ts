import type { CordBotClient } from "@cord/bot-sdk";

export const DEFAULT_BLOCKED_WORDS = ["scam-link.example"];

export function getBlockedWords(customWords?: string[]): string[] {
  const source =
    customWords ??
    (process.env.MODBOT_BLOCKED_WORDS
      ? process.env.MODBOT_BLOCKED_WORDS.split(",")
      : DEFAULT_BLOCKED_WORDS);

  return source.map((w) => w.trim().toLowerCase()).filter(Boolean);
}

export default function registerAutoModEvent(
  bot: CordBotClient,
  context?: { blockedWords?: string[] },
) {
  const words = getBlockedWords(context?.blockedWords);
  if (words.length === 0) return;

  bot.onMessage(async (message) => {
    const lower = message.content.toLowerCase();
    const matched = words.find((word) => lower.includes(word));
    if (!matched) return;

    await bot.rest.deleteMessage(message.channelId, message.id);
    const handle = message.author.username
      ? `@${message.author.username}`
      : message.author.name || "member";
    await bot.rest.sendMessage(
      message.channelId,
      `🛡️ Removed a message from **${handle}** that matched the server automod filter.`,
    );
  });
}
