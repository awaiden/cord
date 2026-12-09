import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";

export default function registerNowPlaying(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("nowplaying", "Show the currently playing track"),
    execute: async (ctx: CommandContext) => {
      const player = manager.getPlayer(ctx.guildId);
      if (!player.current) {
        await ctx.reply("Nothing is currently playing.");
        return;
      }
      await ctx.reply(
        `🎵 **${player.current.title}** (${player.status}) • Volume: ${player.volume}% • Loop: ${player.loopMode}`,
      );
    },
  };
}