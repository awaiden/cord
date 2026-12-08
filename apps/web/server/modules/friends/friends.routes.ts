import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth, requireHumanAuth } from "../../middleware/auth";
import {
  blockUserParamSchema,
  friendRequestSchema,
  friendshipIdParamSchema,
} from "./friends.schema";
import { friendsService } from "./friends.service";

export const friendRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth, requireHumanAuth)
  .get("/", async (c) => {
    const user = c.get("user");
    const data = await friendsService.list(user.id);
    return c.json(data);
  })
  .post("/request", zValidator("json", friendRequestSchema), async (c) => {
    const user = c.get("user");
    const { username } = c.req.valid("json");
    const friendship = await friendsService.sendRequest(user.id, username);
    return c.json({ friendship }, 201);
  })
  .post("/:friendshipId/accept", zValidator("param", friendshipIdParamSchema), async (c) => {
    const user = c.get("user");
    const { friendshipId } = c.req.valid("param");
    const friendship = await friendsService.acceptRequest(user.id, friendshipId);
    return c.json({ friendship });
  })
  .delete("/:friendshipId", zValidator("param", friendshipIdParamSchema), async (c) => {
    const user = c.get("user");
    const { friendshipId } = c.req.valid("param");
    await friendsService.remove(user.id, friendshipId);
    return c.json({ ok: true });
  })
  .post("/block/:userId", zValidator("param", blockUserParamSchema), async (c) => {
    const user = c.get("user");
    const { userId } = c.req.valid("param");
    const friendship = await friendsService.blockUser(user.id, userId);
    return c.json({ friendship }, 201);
  })
  .delete("/block/:userId", zValidator("param", blockUserParamSchema), async (c) => {
    const user = c.get("user");
    const { userId } = c.req.valid("param");
    await friendsService.unblockUser(user.id, userId);
    return c.json({ ok: true });
  });
