import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";
import { resolveTrack } from "../resolver";

export default function registerPlay(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder(
      "play",
      "Play a station (lofi, synthwave, jazz), audio URL, or YouTube search",
    ).addOption("query", "Station name, audio URL, or YouTube search", true),
    execute: async (ctx: CommandContext) => {
      const query = ctx.args.query?.trim();
      if (!query) {
        await ctx.reply("Please provide a song, station (`lofi`), or audio URL.");
        return;
      }

      const userVoice = manager.getUserVoiceChannel(ctx.user.id);
      if (!userVoice || userVoice.guildId !== ctx.guildId) {
        await ctx.reply("Join a **Voice Channel** first, then run `/play`!");
        return;
      }

      try {
        const track = await resolveTrack(query, {
          id: ctx.user.id,
          name: ctx.user.name,
          username: ctx.user.username,
        });
        const player = manager.getPlayer(ctx.guildId);
        const res = player.enqueue(userVoice.channelId, track);

        if (res.startedImmediately) {
          await ctx.reply(`🎵 Now playing **${track.title}**`);
        } else {
          await ctx.reply(`➕ Added **${track.title}** to queue (position #${res.position})`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to play track";
        await ctx.reply(`❌ ${msg}`);
      }
    },
  };
}