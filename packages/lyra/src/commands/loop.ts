import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { LoopMode, MusicManager } from "../player";

export default function registerLoop(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("loop", "Set loop mode (off, track, queue)").addOption(
      "mode",
      "off | track | queue",
      true,
    ),
    execute: async (ctx: CommandContext) => {
      const mode = ctx.args.mode?.trim().toLowerCase() as LoopMode;
      if (mode !== "off" && mode !== "track" && mode !== "queue") {
        await ctx.reply("Loop mode must be `off`, `track`, or `queue`.");
        return;
      }
      const player = manager.getPlayer(ctx.guildId);
      player.setLoopMode(mode);
      await ctx.reply(`🔁 Loop mode set to **${mode}**.`);
    },
  };
}