import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";

export default function registerSkip(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("skip", "Skip the current track"),
    execute: async (ctx: CommandContext) => {
      const player = manager.getPlayer(ctx.guildId);
      if (!player.current) {
        await ctx.reply("Nothing is currently playing.");
        return;
      }
      const next = player.skip();
      if (next) {
        await ctx.reply(`⏭️ Skipped! Now playing **${next.title}**`);
      } else {
        await ctx.reply("⏭️ Skipped! Queue is now empty.");
      }
    },
  };
}