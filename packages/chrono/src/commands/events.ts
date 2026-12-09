import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModule } from "../loader";

export default {
  command: new SlashCommandBuilder("events", "List upcoming scheduled events in this server"),
  async execute(ctx) {
    const { events } = await ctx.rest.listEvents(ctx.guildId);
    const active = events.filter((e) => e.status === "scheduled" || e.status === "active");

    if (active.length === 0) {
      await ctx.reply("📅 No upcoming events scheduled. Use `/schedule` to create one!");
      return;
    }

    const lines = active.slice(0, 10).map((ev) => {
      const when = new Date(ev.startsAt).toISOString().replace("T", " ").slice(0, 16) + " UTC";
      const loc = ev.location ? ` · ${ev.location}` : "";
      return `• **${ev.name}** — ${when}${loc} (${ev.rsvpCount} RSVP)`;
    });

    await ctx.reply(`📅 **Upcoming Events (${active.length})**\n${lines.join("\n")}`);
  },
} satisfies CommandModule;
