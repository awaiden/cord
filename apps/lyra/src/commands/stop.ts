import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";

export default function registerStop(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("stop", "Stop playback and clear the queue"),
    execute: async (ctx: CommandContext) => {
      const player = manager.getPlayer(ctx.guildId);
      player.stop();
      await ctx.reply("⏹️ Stopped playback and cleared the queue.");
    },
  };
}