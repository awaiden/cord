import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import {
  createRoleSchema,
  guildParamSchema,
  guildRoleParamSchema,
  reorderRolesSchema,
  updateRoleSchema,
} from "./roles.schema";
import { rolesService } from "./roles.service";

export const roleRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/", zValidator("param", guildParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId } = c.req.valid("param");
    const roles = await rolesService.listForGuild(guildId, user.id);
    return c.json({ roles });
  })
  .post(
    "/",
    zValidator("param", guildParamSchema),
    zValidator("json", createRoleSchema),
    async (c) => {
      const user = c.get("user");
      const { guildId } = c.req.valid("param");
      const input = c.req.valid("json");
      const role = await rolesService.create(guildId, user.id, input);
      return c.json({ role }, 201);
    },
  )
  .patch(
    "/reorder",
    zValidator("param", guildParamSchema),
    zValidator("json", reorderRolesSchema),
    async (c) => {
      const user = c.get("user");
      const { guildId } = c.req.valid("param");
      const { roleIds } = c.req.valid("json");
      const roles = await rolesService.reorder(guildId, user.id, roleIds);
      return c.json({ roles });
    },
  )
  .patch(
    "/:roleId",
    zValidator("param", guildRoleParamSchema),
    zValidator("json", updateRoleSchema),
    async (c) => {
      const user = c.get("user");
      const { guildId, roleId } = c.req.valid("param");
      const input = c.req.valid("json");
      const role = await rolesService.update(guildId, roleId, user.id, input);
      return c.json({ role });
    },
  )
  .delete("/:roleId", zValidator("param", guildRoleParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId, roleId } = c.req.valid("param");
    await rolesService.remove(guildId, roleId, user.id);
    return c.json({ ok: true });
  });
