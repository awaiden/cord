import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("eventhelp", "List all EventBot commands"),
  async execute(ctx) {
    const cmds = ctx.client
      .getRegisteredCommands()
      .map((cmd) => `• \`/${cmd.name}\` — ${cmd.description}`);

    await ctx.reply(`📅 **EventBot Commands**\n${cmds.join("\n")}`);
  },
} satisfies CommandModule;
