import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { type AuthVariables, requireAuth, requireRole } from "../../middleware/auth";
import {
  updateProfileSchema,
  updateUserRoleSchema,
  userIdParamSchema,
  userSearchQuerySchema,
} from "./users.schema";
import { usersService } from "./users.service";

export const userRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/", async (c) => {
    const current = c.get("user");
    const profile = await usersService.getMe(current.id);
    return c.json({ user: profile });
  })
  .patch("/", zValidator("json", updateProfileSchema), async (c) => {
    const current = c.get("user");
    const input = c.req.valid("json");
    const profile = await usersService.updateMe(current.id, input);
    return c.json({ user: profile });
  });

export const adminUserRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/search", zValidator("query", userSearchQuerySchema), async (c) => {
    const current = c.get("user");
    const { q } = c.req.valid("query");
    const users = await usersService.searchUsers(q, current.id);
    return c.json({ users });
  })
  .get("/", requireRole("admin"), async (c) => {
    const users = await usersService.listUsers();
    return c.json({ users });
  })
  .patch(
    "/:id/role",
    requireRole("admin"),
    zValidator("param", userIdParamSchema),
    zValidator("json", updateUserRoleSchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const { role } = c.req.valid("json");
      const user = await usersService.updateRole(id, role);
      return c.json({ user });
    },
  );
