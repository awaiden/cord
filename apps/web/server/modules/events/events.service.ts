import { and, asc, eq, inArray } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import { PermissionFlags } from "@cord/shared/permissions";
import { BadRequestError, NotFoundError } from "../../common/errors";
import { channels, db, guildEventRsvps, guildEvents, user as userTable } from "../../db";
import { gatewayHub } from "../../gateway/runtime";
import { permissionsService } from "../permissions/permissions.service";

export const eventsService = {
  async listForGuild(guildId: string, userId: string) {
    await permissionsService.getMemberContext(guildId, userId);

    const events = await db
      .select()
      .from(guildEvents)
      .where(eq(guildEvents.guildId, guildId))
      .orderBy(asc(guildEvents.startsAt));

    if (events.length === 0) return [];

    const eventIds = events.map((e) => e.id);
    const creatorIds = Array.from(new Set(events.map((e) => e.creatorId)));
    const channelIds = Array.from(
      new Set(events.map((e) => e.channelId).filter((id): id is string => Boolean(id))),
    );

    const [creators, rsvps, linkedChannels] = await Promise.all([
      db
        .select({
          id: userTable.id,
          name: userTable.name,
          username: userTable.username,
        })
        .from(userTable)
        .where(inArray(userTable.id, creatorIds)),
      db.select().from(guildEventRsvps).where(inArray(guildEventRsvps.eventId, eventIds)),
      channelIds.length > 0
        ? db
            .select({ id: channels.id, name: channels.name })
            .from(channels)
            .where(inArray(channels.id, channelIds))
        : Promise.resolve([]),
    ]);

    const creatorMap = new Map(creators.map((c) => [c.id, c]));
    const channelMap = new Map(linkedChannels.map((c) => [c.id, c]));
    const rsvpMap = new Map<string, string[]>();
    for (const r of rsvps) {
      const list = rsvpMap.get(r.eventId) ?? [];
      list.push(r.userId);
      rsvpMap.set(r.eventId, list);
    }

    return events.map((ev) => {
      const rsvpUserIds = rsvpMap.get(ev.id) ?? [];
      return {
        ...ev,
        creator: creatorMap.get(ev.creatorId) ?? null,
        channel: ev.channelId ? (channelMap.get(ev.channelId) ?? null) : null,
        rsvpCount: rsvpUserIds.length,
        interestedByMe: rsvpUserIds.includes(userId),
      };
    });
  },

  async create(
    guildId: string,
    userId: string,
    input: {
      name: string;
      description?: string;
      channelId?: string | null;
      location?: string;
      startsAt: string;
      endsAt?: string | null;
    },
  ) {
    await permissionsService.assertGuildPermission(guildId, userId, PermissionFlags.MANAGE_EVENTS);

    if (input.channelId) {
      const [ch] = await db
        .select({ id: channels.id, guildId: channels.guildId })
        .from(channels)
        .where(eq(channels.id, input.channelId))
        .limit(1);
      if (!ch || ch.guildId !== guildId) {
        throw new BadRequestError("Channel does not belong to this server");
      }
    }

    const startsAt = new Date(input.startsAt);
    const endsAt = input.endsAt ? new Date(input.endsAt) : null;
    if (endsAt && endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestError("End time must be after start time");
    }

    const [created] = await db
      .insert(guildEvents)
      .values({
        id: generateId(),
        guildId,
        channelId: input.channelId ?? null,
        creatorId: userId,
        name: input.name,
        description: input.description ?? null,
        location: input.location ?? null,
        startsAt,
        endsAt,
        status: "scheduled",
      })
      .returning();

    if (created) {
      await gatewayHub.dispatchToGuild(
        guildId,
        "GUILD_EVENT_CREATE",
        created,
        GatewayIntents.GUILD_SCHEDULED_EVENTS,
      );
    }

    return created;
  },

  async update(
    guildId: string,
    eventId: string,
    userId: string,
    input: {
      name?: string;
      description?: string | null;
      channelId?: string | null;
      location?: string | null;
      startsAt?: string;
      endsAt?: string | null;
      status?: "scheduled" | "active" | "completed" | "canceled";
    },
  ) {
    await permissionsService.assertGuildPermission(guildId, userId, PermissionFlags.MANAGE_EVENTS);

    const patch: Partial<typeof guildEvents.$inferInsert> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.description !== undefined) patch.description = input.description;
    if (input.channelId !== undefined) patch.channelId = input.channelId;
    if (input.location !== undefined) patch.location = input.location;
    if (input.startsAt !== undefined) patch.startsAt = new Date(input.startsAt);
    if (input.endsAt !== undefined) patch.endsAt = input.endsAt ? new Date(input.endsAt) : null;
    if (input.status !== undefined) patch.status = input.status;

    const [updated] = await db
      .update(guildEvents)
      .set(patch)
      .where(and(eq(guildEvents.id, eventId), eq(guildEvents.guildId, guildId)))
      .returning();

    if (!updated) {
      throw new NotFoundError("Scheduled event not found");
    }

    await gatewayHub.dispatchToGuild(
      guildId,
      "GUILD_EVENT_UPDATE",
      updated,
      GatewayIntents.GUILD_SCHEDULED_EVENTS,
    );

    return updated;
  },

  async remove(guildId: string, eventId: string, userId: string) {
    await permissionsService.assertGuildPermission(guildId, userId, PermissionFlags.MANAGE_EVENTS);

    const [deleted] = await db
      .delete(guildEvents)
      .where(and(eq(guildEvents.id, eventId), eq(guildEvents.guildId, guildId)))
      .returning();

    if (!deleted) {
      throw new NotFoundError("Scheduled event not found");
    }

    await gatewayHub.dispatchToGuild(
      guildId,
      "GUILD_EVENT_DELETE",
      { guildId, eventId },
      GatewayIntents.GUILD_SCHEDULED_EVENTS,
    );
  },

  async setRsvp(guildId: string, eventId: string, userId: string, interested: boolean) {
    await permissionsService.getMemberContext(guildId, userId);

    const [ev] = await db
      .select()
      .from(guildEvents)
      .where(and(eq(guildEvents.id, eventId), eq(guildEvents.guildId, guildId)))
      .limit(1);

    if (!ev) {
      throw new NotFoundError("Scheduled event not found");
    }

    if (interested) {
      await db
        .insert(guildEventRsvps)
        .values({ eventId, userId })
        .onConflictDoNothing();
    } else {
      await db
        .delete(guildEventRsvps)
        .where(and(eq(guildEventRsvps.eventId, eventId), eq(guildEventRsvps.userId, userId)));
    }

    const rsvps = await db
      .select({ userId: guildEventRsvps.userId })
      .from(guildEventRsvps)
      .where(eq(guildEventRsvps.eventId, eventId));

    await gatewayHub.dispatchToGuild(
      guildId,
      "GUILD_EVENT_RSVP_UPDATE",
      { guildId, eventId, userId, interested, rsvpCount: rsvps.length },
      GatewayIntents.GUILD_SCHEDULED_EVENTS,
    );

    return { eventId, interested, rsvpCount: rsvps.length };
  },
};
