import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import {
  createGuildSchema,
  guildIdParamSchema,
  guildMemberParamSchema,
  moderationReasonSchema,
  updateGuildSchema,
  updateMemberRolesSchema,
} from "./guilds.schema";
import { guildsService } from "./guilds.service";

export const guildRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/", async (c) => {
    const user = c.get("user");
    const guilds = await guildsService.listForUser(user.id);
    return c.json({ guilds });
  })
  .post("/", zValidator("json", createGuildSchema), async (c) => {
    const user = c.get("user");
    const input = c.req.valid("json");
    const guild = await guildsService.create(user.id, input);
    return c.json({ guild }, 201);
  })
  .get("/:guildId", zValidator("param", guildIdParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId } = c.req.valid("param");
    const data = await guildsService.getDetails(guildId, user.id);
    return c.json(data);
  })
  .patch(
    "/:guildId",
    zValidator("param", guildIdParamSchema),
    zValidator("json", updateGuildSchema),
    async (c) => {
      const user = c.get("user");
      const { guildId } = c.req.valid("param");
      const input = c.req.valid("json");
      const guild = await guildsService.update(guildId, user.id, input);
      return c.json({ guild });
    },
  )
  .delete("/:guildId", zValidator("param", guildIdParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId } = c.req.valid("param");
    await guildsService.remove(guildId, user.id);
    return c.json({ ok: true });
  })
  .post("/:guildId/leave", zValidator("param", guildIdParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId } = c.req.valid("param");
    await guildsService.leave(guildId, user.id);
    return c.json({ ok: true });
  })
  .get("/:guildId/members", zValidator("param", guildIdParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId } = c.req.valid("param");
    const members = await guildsService.listMembers(guildId, user.id);
    return c.json({ members });
  })
  .patch(
    "/:guildId/members/:userId/roles",
    zValidator("param", guildMemberParamSchema),
    zValidator("json", updateMemberRolesSchema),
    async (c) => {
      const actor = c.get("user");
      const { guildId, userId } = c.req.valid("param");
      const { roleIds } = c.req.valid("json");
      const result = await guildsService.updateMemberRoles(guildId, actor.id, userId, roleIds);
      return c.json(result);
    },
  )
  .post(
    "/:guildId/members/:userId/kick",
    zValidator("param", guildMemberParamSchema),
    async (c) => {
      const actor = c.get("user");
      const { guildId, userId } = c.req.valid("param");
      await guildsService.kickMember(guildId, actor.id, userId);
      return c.json({ ok: true });
    },
  )
  .get("/:guildId/bans", zValidator("param", guildIdParamSchema), async (c) => {
    const actor = c.get("user");
    const { guildId } = c.req.valid("param");
    const bans = await guildsService.listBans(guildId, actor.id);
    return c.json({ bans });
  })
  .post(
    "/:guildId/bans/:userId",
    zValidator("param", guildMemberParamSchema),
    zValidator("json", moderationReasonSchema),
    async (c) => {
      const actor = c.get("user");
      const { guildId, userId } = c.req.valid("param");
      const { reason } = c.req.valid("json");
      const ban = await guildsService.banMember(guildId, actor.id, userId, reason);
      return c.json({ ban }, 201);
    },
  )
  .delete("/:guildId/bans/:userId", zValidator("param", guildMemberParamSchema), async (c) => {
    const actor = c.get("user");
    const { guildId, userId } = c.req.valid("param");
    await guildsService.unbanMember(guildId, actor.id, userId);
    return c.json({ ok: true });
  });
