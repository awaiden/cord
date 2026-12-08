import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import {
  channelParamSchema,
  createMessageSchema,
  listMessagesQuerySchema,
  messageParamSchema,
  reactionParamSchema,
  updateMessageSchema,
} from "./messages.schema";
import { messagesService } from "./messages.service";

export const messageRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get(
    "/",
    zValidator("param", channelParamSchema),
    zValidator("query", listMessagesQuerySchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const { before, limit } = c.req.valid("query");
      const result = await messagesService.list(channelId, user.id, { before, limit });
      return c.json(result);
    },
  )
  .get("/pins", zValidator("param", channelParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId } = c.req.valid("param");
    const messages = await messagesService.listPinned(channelId, user.id);
    return c.json({ messages });
  })
  .post(
    "/",
    zValidator("param", channelParamSchema),
    zValidator("json", createMessageSchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const input = c.req.valid("json");
      const message = await messagesService.create(channelId, user.id, input);
      return c.json({ message }, 201);
    },
  )
  .patch(
    "/:messageId",
    zValidator("param", messageParamSchema),
    zValidator("json", updateMessageSchema),
    async (c) => {
      const user = c.get("user");
      const { channelId, messageId } = c.req.valid("param");
      const { content } = c.req.valid("json");
      const message = await messagesService.update(channelId, messageId, user.id, content);
      return c.json({ message });
    },
  )
  .delete("/:messageId", zValidator("param", messageParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId, messageId } = c.req.valid("param");
    await messagesService.remove(channelId, messageId, user.id);
    return c.json({ ok: true });
  })
  .put("/:messageId/pin", zValidator("param", messageParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId, messageId } = c.req.valid("param");
    const message = await messagesService.setPinned(channelId, messageId, user.id, true);
    return c.json({ message });
  })
  .delete("/:messageId/pin", zValidator("param", messageParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId, messageId } = c.req.valid("param");
    const message = await messagesService.setPinned(channelId, messageId, user.id, false);
    return c.json({ message });
  })
  .put("/:messageId/reactions/:emoji", zValidator("param", reactionParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId, messageId, emoji } = c.req.valid("param");
    await messagesService.addReaction(channelId, messageId, user.id, decodeURIComponent(emoji));
    return c.json({ ok: true });
  })
  .delete("/:messageId/reactions/:emoji", zValidator("param", reactionParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId, messageId, emoji } = c.req.valid("param");
    await messagesService.removeReaction(channelId, messageId, user.id, decodeURIComponent(emoji));
    return c.json({ ok: true });
  })
  .post("/typing", zValidator("param", channelParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId } = c.req.valid("param");
    await messagesService.triggerTyping(channelId, user.id);
    return c.json({ ok: true });
  });
