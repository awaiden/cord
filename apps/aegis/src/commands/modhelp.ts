import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("modhelp", "List all ModBot commands"),
  async execute(ctx) {
    const cmds = ctx.client
      .getRegisteredCommands()
      .map((cmd) => `• \`/${cmd.name}\` — ${cmd.description}`);

    await ctx.reply(`🛡️ **ModBot Commands**\n${cmds.join("\n")}`);
  },
} satisfies CommandModule;
