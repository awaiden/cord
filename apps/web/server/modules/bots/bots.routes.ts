import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import {
  type AuthVariables,
  requireAuth,
  requireBotAuth,
  requireHumanAuth,
} from "../../middleware/auth";
import {
  botCommandParamSchema,
  botIdParamSchema,
  channelIdParamSchema,
  createBotCommandSchema,
  createBotSchema,
  guildIdParamSchema,
  installBotSchema,
  invokeCommandSchema,
  syncBotCommandsSchema,
  updateBotSchema,
} from "./bots.schema";
import { botsService } from "./bots.service";

export const botSelfRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth, requireBotAuth)
  .get("/", async (c) => {
    const botApp = c.get("botApplication")!;
    const bot = await botsService.getSelf(botApp.id);
    return c.json({ bot });
  })
  .put("/commands", zValidator("json", syncBotCommandsSchema), async (c) => {
    const botApp = c.get("botApplication")!;
    const input = c.req.valid("json");
    const commands = await botsService.syncCommands(botApp.id, input);
    return c.json({ commands });
  });

export const botRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth, requireHumanAuth)
  .get("/", async (c) => {
    const user = c.get("user");
    const bots = await botsService.listOwned(user.id);
    return c.json({ bots });
  })
  .get("/directory", async (c) => {
    const user = c.get("user");
    const bots = await botsService.listDirectory(user.id);
    return c.json({ bots });
  })
  .post("/", zValidator("json", createBotSchema), async (c) => {
    const user = c.get("user");
    const input = c.req.valid("json");
    const result = await botsService.create(user.id, input);
    return c.json(result, 201);
  })
  .patch(
    "/:botId",
    zValidator("param", botIdParamSchema),
    zValidator("json", updateBotSchema),
    async (c) => {
      const user = c.get("user");
      const { botId } = c.req.valid("param");
      const input = c.req.valid("json");
      const bot = await botsService.update(botId, user.id, input);
      return c.json({ bot });
    },
  )
  .post("/:botId/reset-token", zValidator("param", botIdParamSchema), async (c) => {
    const user = c.get("user");
    const { botId } = c.req.valid("param");
    const result = await botsService.resetToken(botId, user.id);
    return c.json(result);
  })
  .delete("/:botId", zValidator("param", botIdParamSchema), async (c) => {
    const user = c.get("user");
    const { botId } = c.req.valid("param");
    await botsService.remove(botId, user.id);
    return c.json({ ok: true });
  })
  .post(
    "/:botId/commands",
    zValidator("param", botIdParamSchema),
    zValidator("json", createBotCommandSchema),
    async (c) => {
      const user = c.get("user");
      const { botId } = c.req.valid("param");
      const input = c.req.valid("json");
      const command = await botsService.createCommand(botId, user.id, input);
      return c.json({ command }, 201);
    },
  )
  .delete("/:botId/commands/:commandId", zValidator("param", botCommandParamSchema), async (c) => {
    const user = c.get("user");
    const { botId, commandId } = c.req.valid("param");
    await botsService.deleteCommand(botId, commandId, user.id);
    return c.json({ ok: true });
  })
  .post(
    "/:botId/install",
    zValidator("param", botIdParamSchema),
    zValidator("json", installBotSchema),
    async (c) => {
      const user = c.get("user");
      const { botId } = c.req.valid("param");
      const { guildId, permissions } = c.req.valid("json");
      const result = await botsService.installToGuild(botId, user.id, guildId, permissions);
      return c.json(result);
    },
  );

export const guildBotCommandRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/", zValidator("param", guildIdParamSchema), async (c) => {
    const user = c.get("user");
    const { guildId } = c.req.valid("param");
    const result = await botsService.listGuildBotsAndCommands(guildId, user.id);
    return c.json(result);
  });

export const channelCommandRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .post(
    "/",
    zValidator("param", channelIdParamSchema),
    zValidator("json", invokeCommandSchema),
    async (c) => {
      const user = c.get("user");
      const { channelId } = c.req.valid("param");
      const input = c.req.valid("json");
      const result = await botsService.invokeSlashCommand(channelId, user.id, input);
      return c.json(result, 201);
    },
  );
