import { type CommandContext, SlashCommandBuilder } from "@cord/bot-sdk";
import { BUILTIN_STATIONS } from "../stations";

export default {
  command: new SlashCommandBuilder("stations", "List built-in radio stations for /play"),
  execute: async (ctx: CommandContext) => {
    const lines = BUILTIN_STATIONS.map(
      (s) => `• \`/play ${s.key}\` — **${s.name}**: ${s.description}`,
    );
    await ctx.reply(`📻 **Built-in Radio Stations:**\n${lines.join("\n")}`);
  },
};