import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { BadRequestError } from "../../common/errors";
import { type AuthVariables, requireAuth, requireHumanAuth } from "../../middleware/auth";
import {
  authorizeApproveSchema,
  authorizeInfoQuerySchema,
  tokenExchangeSchema,
} from "./oauth2.schema";
import { oauth2Service } from "./oauth2.service";

export const oauth2Routes = new Hono<{ Variables: AuthVariables }>()
  .get(
    "/authorize-info",
    requireAuth,
    requireHumanAuth,
    zValidator("query", authorizeInfoQuerySchema),
    async (c) => {
      const user = c.get("user");
      const query = c.req.valid("query");
      const info = await oauth2Service.getAuthorizeInfo(user.id, query);
      return c.json(info);
    },
  )
  .post(
    "/authorize",
    requireAuth,
    requireHumanAuth,
    zValidator("json", authorizeApproveSchema),
    async (c) => {
      const user = c.get("user");
      const input = c.req.valid("json");
      const result = await oauth2Service.approveAuthorize(user.id, input);
      return c.json(result);
    },
  )
  .post("/token", async (c) => {
    const contentType = c.req.header("content-type") ?? "";
    let rawBody: Record<string, unknown>;
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const form = await c.req.parseBody();
      rawBody = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [k, typeof v === "string" ? v : ""]),
      );
    } else {
      rawBody = await c.req.json().catch(() => ({}));
    }

    const parsed = tokenExchangeSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid token request");
    }

    const token = await oauth2Service.exchangeCode(parsed.data);
    return c.json(token);
  })
  .get("/users/@me", async (c) => {
    const auth = await oauth2Service.authenticateBearerToken(
      c.req.header("authorization"),
      "identify",
    );
    const user = await oauth2Service.getOAuthUser(auth.userId);
    return c.json({ user });
  })
  .get("/users/@me/guilds", async (c) => {
    const auth = await oauth2Service.authenticateBearerToken(
      c.req.header("authorization"),
      "guilds",
    );
    const guilds = await oauth2Service.getOAuthUserGuilds(auth.userId, auth.botUserId);
    return c.json({ guilds });
  });
