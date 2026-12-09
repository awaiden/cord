import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  return parts.join(" ");
}

export default {
  command: new SlashCommandBuilder(
    "countdown",
    "Show time remaining until an upcoming event",
  ).addOption("name", "Optional event name filter", false),
  async execute(ctx) {
    const { events } = await ctx.rest.listEvents(ctx.guildId);
    const now = Date.now();
    const query = (ctx.args.name ?? "").trim().toLowerCase();

    const upcoming = events
      .filter((e) => e.status === "scheduled" && new Date(e.startsAt).getTime() > now)
      .filter((e) => !query || e.name.toLowerCase().includes(query))
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());

    const target = upcoming[0];
    if (!target) {
      await ctx.reply(
        query
          ? `⏳ No upcoming event matching \`${ctx.args.name}\`.`
          : "⏳ No upcoming scheduled events found.",
      );
      return;
    }

    const remaining = new Date(target.startsAt).getTime() - now;
    await ctx.reply(`⏳ **${target.name}** starts in **${formatDuration(remaining)}**.`);
  },
} satisfies CommandModule;
