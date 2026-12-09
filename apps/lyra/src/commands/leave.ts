import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";

export default function registerLeave(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("leave", "Disconnect MusicBot from the voice channel"),
    execute: async (ctx: CommandContext) => {
      const player = manager.getPlayer(ctx.guildId);
      player.leave();
      await ctx.reply("👋 Left the voice channel.");
    },
  };
}