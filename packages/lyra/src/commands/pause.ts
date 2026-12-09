import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";

export default function registerPause(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("pause", "Pause the current track"),
    execute: async (ctx: CommandContext) => {
      const player = manager.getPlayer(ctx.guildId);
      if (!player.pause()) {
        await ctx.reply("Nothing is currently playing.");
        return;
      }
      await ctx.reply(`⏸️ Paused **${player.current?.title ?? "playback"}**.`);
    },
  };
}