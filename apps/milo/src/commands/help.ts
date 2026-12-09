import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("help", "List all CordBot commands"),
  async execute(ctx) {
    const cmds = ctx.client
      .getRegisteredCommands()
      .map((cmd) => `• \`/${cmd.name}\` — ${cmd.description}`);

    await ctx.reply(`🤖 **CordBot Commands**\n${cmds.join("\n")}`);
  },
} satisfies CommandModule;
