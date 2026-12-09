import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("schedule", "Schedule a new server event")
    .addOption("name", "Event name", true)
    .addOption("in_minutes", "Minutes from now until start (1-43200)", true)
    .addOption("location", "Optional location or channel", false)
    .addOption("description", "Optional event description", false),
  async execute(ctx) {
    const name = (ctx.args.name ?? "").trim();
    if (name.length < 2) {
      await ctx.reply("⚠️ Event name must be at least 2 characters.");
      return;
    }

    const parsed = Number(ctx.args.in_minutes ?? 60);
    const inMinutes = Number.isFinite(parsed)
      ? Math.min(43_200, Math.max(1, Math.floor(parsed)))
      : 60;

    const startsAt = new Date(Date.now() + inMinutes * 60_000);
    const endsAt = new Date(startsAt.getTime() + 60 * 60_000);

    const { event } = await ctx.rest.createEvent(ctx.guildId, {
      name,
      description: ctx.args.description?.trim() || undefined,
      location: ctx.args.location?.trim() || undefined,
      channelId: ctx.channelId,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
    });

    await ctx.reply(
      `🗓️ Scheduled **${event.name}** starting in **${inMinutes}m** (${startsAt.toISOString().replace("T", " ").slice(0, 16)} UTC).`,
    );
  },
} satisfies CommandModule;
