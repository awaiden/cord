import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";

export default function registerShuffle(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("shuffle", "Shuffle the music queue"),
    execute: async (ctx: CommandContext) => {
      const player = manager.getPlayer(ctx.guildId);
      if (player.queue.length < 2) {
        await ctx.reply("Need at least 2 tracks in the queue to shuffle.");
        return;
      }
      player.shuffle();
      await ctx.reply(`🔀 Shuffled **${player.queue.length}** tracks in the queue.`);
    },
  };
}