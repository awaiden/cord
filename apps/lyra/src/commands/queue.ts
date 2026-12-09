import { type CommandContext, type CordBotClient, SlashCommandBuilder } from "@cord/bot-sdk";
import type { MusicManager } from "../player";

export default function registerQueue(_bot: CordBotClient, manager: MusicManager) {
  return {
    command: new SlashCommandBuilder("queue", "Show the current music queue"),
    execute: async (ctx: CommandContext) => {
      const player = manager.getPlayer(ctx.guildId);
      if (!player.current && player.queue.length === 0) {
        await ctx.reply("The queue is empty. Use `/play lofi` to start listening!");
        return;
      }

      const lines: string[] = [];
      if (player.current) {
        lines.push(`**Now Playing:** ${player.current.title} (${player.status})`);
      }
      if (player.queue.length > 0) {
        lines.push("", "**Up Next:**");
        player.queue.slice(0, 10).forEach((t, i) => {
          lines.push(`${i + 1}. ${t.title}`);
        });
        if (player.queue.length > 10) {
          lines.push(`...and ${player.queue.length - 10} more`);
        }
      }
      await ctx.reply(lines.join("\n"));
    },
  };
}