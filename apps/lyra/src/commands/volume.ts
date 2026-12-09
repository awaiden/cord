import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";

export default function registerVolume(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("volume", "Set playback volume (0-100)").addOption(
      "level",
      "Volume level from 0 to 100",
      true,
    ),
    execute: async (ctx: CommandContext) => {
      const parsed = Number(ctx.args.level);
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
        await ctx.reply("Please enter a volume between `0` and `100`.");
        return;
      }
      const player = manager.getPlayer(ctx.guildId);
      player.setVolume(parsed);
      await ctx.reply(`🔊 Volume set to **${player.volume}%**.`);
    },
  };
}