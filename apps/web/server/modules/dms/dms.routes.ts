import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import {
  addGroupDmRecipientSchema,
  createDmSchema,
  createGroupDmSchema,
  dmChannelParamSchema,
  dmRecipientParamSchema,
} from "./dms.schema";
import { dmsService } from "./dms.service";

export const dmRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/", async (c) => {
    const user = c.get("user");
    const channels = await dmsService.listForUser(user.id);
    return c.json({ channels });
  })
  .post("/", zValidator("json", createDmSchema), async (c) => {
    const user = c.get("user");
    const { recipientId } = c.req.valid("json");
    const result = await dmsService.createOrFindDm(user.id, recipientId);
    return c.json(result, result.created ? 201 : 200);
  })
  .post("/group", zValidator("json", createGroupDmSchema), async (c) => {
    const user = c.get("user");
    const { name, recipientIds } = c.req.valid("json");
    const channel = await dmsService.createGroupDm(user.id, name, recipientIds);
    return c.json({ channel }, 201);
  })
  .post(
    "/:channelId/recipients",
    zValidator("param", dmChannelParamSchema),
    zValidator("json", addGroupDmRecipientSchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const { userId } = c.req.valid("json");
      await dmsService.addGroupRecipient(channelId, user.id, userId);
      return c.json({ ok: true });
    },
  )
  .delete("/:channelId/recipients/:userId", zValidator("param", dmRecipientParamSchema), async (c) => {
    const user = c.get("user");
    const { channelId, userId } = c.req.valid("param");
    await dmsService.removeGroupRecipient(channelId, user.id, userId);
    return c.json({ ok: true });
  });
