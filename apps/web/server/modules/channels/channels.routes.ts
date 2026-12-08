import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import {
  channelIdParamSchema,
  channelOverwriteParamSchema,
  createChannelSchema,
  guildIdParamSchema,
  readStateBodySchema,
  updateChannelSchema,
  upsertChannelOverwriteSchema,
} from "./channels.schema";
import { channelsService } from "./channels.service";

export const guildChannelRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/", zValidator("param", guildIdParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId } = c.req.valid("param");
    const channels = await channelsService.listForGuild(guildId, user.id);
    return c.json({ channels });
  })
  .post(
    "/",
    zValidator("param", guildIdParamSchema),
    zValidator("json", createChannelSchema),
    async (c) => {
      const user = c.get("user");
      const { guildId } = c.req.valid("param");
      const input = c.req.valid("json");
      const channel = await channelsService.create(guildId, user.id, input);
      return c.json({ channel }, 201);
    },
  );

export const channelRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .patch(
    "/:channelId",
    zValidator("param", channelIdParamSchema),
    zValidator("json", updateChannelSchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const input = c.req.valid("json");
      const channel = await channelsService.update(channelId, user.id, input);
      return c.json({ channel });
    },
  )
  .delete("/:channelId", zValidator("param", channelIdParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId } = c.req.valid("param");
    await channelsService.remove(channelId, user.id);
    return c.json({ ok: true });
  })
  .put(
    "/:channelId/overwrites",
    zValidator("param", channelIdParamSchema),
    zValidator("json", upsertChannelOverwriteSchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const input = c.req.valid("json");
      const overwrite = await channelsService.upsertOverwrite(channelId, user.id, input);
      return c.json({ overwrite });
    },
  )
  .delete(
    "/:channelId/overwrites/:targetId",
    zValidator("param", channelOverwriteParamSchema),
    async (c) => {
      const user = c.get("user");
      const { channelId, targetId } = c.req.valid("param");
      await channelsService.deleteOverwrite(channelId, user.id, targetId);
      return c.json({ ok: true });
    },
  )
  .post(
    "/:channelId/read",
    zValidator("param", channelIdParamSchema),
    zValidator("json", readStateBodySchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const { lastReadMessageId } = c.req.valid("json");
      const readState = await channelsService.markRead(channelId, user.id, lastReadMessageId);
      return c.json({ readState });
    },
  );
