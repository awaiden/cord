import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import {
  createGuildEventSchema,
  guildEventParamSchema,
  guildParamSchema,
  updateGuildEventSchema,
} from "./events.schema";
import { eventsService } from "./events.service";

export const guildEventRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/", zValidator("param", guildParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId } = c.req.valid("param");
    const events = await eventsService.listForGuild(guildId, user.id);
    return c.json({ events });
  })
  .post(
    "/",
    zValidator("param", guildParamSchema),
    zValidator("json", createGuildEventSchema),
    async (c) => {
      const user = c.get("user");
      const { guildId } = c.req.valid("param");
      const input = c.req.valid("json");
      const event = await eventsService.create(guildId, user.id, input);
      return c.json({ event }, 201);
    },
  )
  .patch(
    "/:eventId",
    zValidator("param", guildEventParamSchema),
    zValidator("json", updateGuildEventSchema),
    async (c) => {
      const user = c.get("user");
      const { guildId, eventId } = c.req.valid("param");
      const input = c.req.valid("json");
      const event = await eventsService.update(guildId, eventId, user.id, input);
      return c.json({ event });
    },
  )
  .delete("/:eventId", zValidator("param", guildEventParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId, eventId } = c.req.valid("param");
    await eventsService.remove(guildId, eventId, user.id);
    return c.json({ ok: true });
  })
  .put("/:eventId/rsvp", zValidator("param", guildEventParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId, eventId } = c.req.valid("param");
    const result = await eventsService.setRsvp(guildId, eventId, user.id, true);
    return c.json(result);
  })
  .delete("/:eventId/rsvp", zValidator("param", guildEventParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId, eventId } = c.req.valid("param");
    const result = await eventsService.setRsvp(guildId, eventId, user.id, false);
    return c.json(result);
  });
