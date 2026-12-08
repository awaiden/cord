import { SlashCommandBuilder, type CordBotClient } from "@cord/bot-sdk";

export function registerHelpCommand(bot: CordBotClient) {
  bot.command(
    new SlashCommandBuilder("help", "List available CordBot slash commands"),
    async (ctx) => {
      const commands = ctx.client.getRegisteredCommands();
      const lines = commands.map((cmd) => {
        const opts = (cmd.options ?? [])
          .map((o) => (o.required ? `<${o.name}>` : `[${o.name}]`))
          .join(" ");
        const sig = opts ? `/${cmd.name} ${opts}` : `/${cmd.name}`;
        return `• \`${sig}\` — ${cmd.description}`;
      });

      await ctx.reply(`🤖 **CordBot Commands**\n${lines.join("\n")}`);
    },
  );
}
