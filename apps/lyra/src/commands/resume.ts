import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";

export default function registerResume(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("resume", "Resume paused playback"),
    execute: async (ctx: CommandContext) => {
      const player = manager.getPlayer(ctx.guildId);
      if (!player.resume()) {
        await ctx.reply("Playback is not paused.");
        return;
      }
      await ctx.reply(`▶️ Resumed **${player.current?.title ?? "playback"}**.`);
    },
  };
}