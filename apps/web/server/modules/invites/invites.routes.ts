import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import { createInviteSchema, guildIdParamSchema, inviteCodeParamSchema } from "./invites.schema";
import { invitesService } from "./invites.service";

export const guildInviteRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/", zValidator("param", guildIdParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId } = c.req.valid("param");
    const invites = await invitesService.listForGuild(guildId, user.id);
    return c.json({ invites });
  })
  .post(
    "/",
    zValidator("param", guildIdParamSchema),
    zValidator("json", createInviteSchema),
    async (c) => {
      const user = c.get("user");
      const { guildId } = c.req.valid("param");
      const input = c.req.valid("json");
      const invite = await invitesService.create(guildId, user.id, input);
      return c.json({ invite }, 201);
    },
  );

export const inviteRoutes = new Hono<{ Variables: AuthVariables }>()
  .get("/:code", zValidator("param", inviteCodeParamSchema), async (c) => {
    const { code } = c.req.valid("param");
    const preview = await invitesService.getPreview(code);
    return c.json({ invite: preview });
  })
  .post("/:code/join", requireAuth, zValidator("param", inviteCodeParamSchema), async (c) => {
    const user = c.get("user");
    const { code } = c.req.valid("param");
    const result = await invitesService.joinByCode(code, user.id);
    return c.json(result);
  })
  .delete("/:code", requireAuth, zValidator("param", inviteCodeParamSchema), async (c) => {
    const user = c.get("user");
    const { code } = c.req.valid("param");
    await invitesService.revoke(code, user.id);
    return c.json({ ok: true });
  });
