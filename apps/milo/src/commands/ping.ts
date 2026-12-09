import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("ping", "Check CordBot gateway status and latency"),
  async execute(ctx) {
    const start = Date.now();
    await ctx.deferTyping();
    const latency = Date.now() - start;
    await ctx.reply(`🏓 Pong! Gateway operational (${latency}ms REST roundtrip).`);
  },
} satisfies CommandModule;
