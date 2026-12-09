import { Hono } from "hono";
import type { GatewayUserSummary } from "./gateway/hub";
import { auth } from "./auth";
import { errorHandler } from "./common/errors";
import { gatewayHub } from "./gateway/runtime";
import { rateLimit } from "./middleware/rate-limit";
import { pwaStaticHeaders } from "./middleware/pwa-headers";
import {
  botRoutes,
  botSelfRoutes,
  channelCommandRoutes,
  guildBotCommandRoutes,
} from "./modules/bots/bots.routes";
import { channelRoutes, guildChannelRoutes } from "./modules/channels/channels.routes";
import { dmRoutes } from "./modules/dms/dms.routes";
import { guildEventRoutes } from "./modules/events/events.routes";
import { friendRoutes } from "./modules/friends/friends.routes";
import { guildRoutes } from "./modules/guilds/guilds.routes";
import { guildInviteRoutes, inviteRoutes } from "./modules/invites/invites.routes";
import { messageRoutes } from "./modules/messages/messages.routes";
import { oauth2Routes } from "./modules/oauth2/oauth2.routes";
import { roleRoutes } from "./modules/roles/roles.routes";
import { uploadRoutes } from "./modules/uploads/uploads.routes";
import { adminUserRoutes, userRoutes } from "./modules/users/users.routes";
import { voiceRoutes } from "./modules/voice/voice.routes";

const api = new Hono()
  .basePath("/api")
  .use(
    "*",
    rateLimit({
      windowMs: 60_000,
      max: process.env.NODE_ENV === "production" ? 600 : 2000,
    }),
  )
  .get("/health", (c) => {
    return c.json({ ok: true });
  })
  .route("/me", userRoutes)
  .route("/users", adminUserRoutes)
  .route("/guilds", guildRoutes)
  .route("/guilds/:guildId/invites", guildInviteRoutes)
  .route("/guilds/:guildId/roles", roleRoutes)
  .route("/guilds/:guildId/channels", guildChannelRoutes)
  .route("/guilds/:guildId/events", guildEventRoutes)
  .route("/guilds/:guildId/commands", guildBotCommandRoutes)
  .route("/invites", inviteRoutes)
  .route("/channels", channelRoutes)
  .route("/channels/:channelId/messages", messageRoutes)
  .route("/channels/:channelId/commands", channelCommandRoutes)
  .route("/uploads", uploadRoutes)
  .route("/friends", friendRoutes)
  .route("/dms", dmRoutes)
  .route("/voice", voiceRoutes)
  .route("/oauth2", oauth2Routes)
  .route("/bots/@me", botSelfRoutes)
  .route("/bots", botRoutes);

const MILO_DASHBOARD_URL = (process.env.MILO_DASHBOARD_URL ?? "http://127.0.0.1:3002").replace(
  /\/+$/,
  "",
);

async function proxyMiloDashboard(rawRequest: Request): Promise<Response> {
  const incomingUrl = new URL(rawRequest.url);
  const targetUrl = `${MILO_DASHBOARD_URL}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(rawRequest.headers);
  headers.set(
    "x-forwarded-host",
    rawRequest.headers.get("x-forwarded-host") ?? incomingUrl.host,
  );
  headers.set(
    "x-forwarded-proto",
    rawRequest.headers.get("x-forwarded-proto") ?? incomingUrl.protocol.replace(":", ""),
  );
  headers.delete("host");

  const hasBody = rawRequest.method !== "GET" && rawRequest.method !== "HEAD";
  try {
    const upstream = await fetch(targetUrl, {
      method: rawRequest.method,
      headers,
      body: hasBody ? await rawRequest.arrayBuffer() : undefined,
      redirect: "manual",
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: upstream.headers,
    });
  } catch {
    return new Response(
      "Milo dashboard is currently starting up or unavailable. Please try again in a moment.",
      { status: 502, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }
}

const app = new Hono<{ Variables: { gatewayCookieUser: GatewayUserSummary | null } }>()
  .onError(errorHandler)
  .on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw))
  .all("/milo", (c) => proxyMiloDashboard(c.req.raw))
  .all("/milo/*", (c) => proxyMiloDashboard(c.req.raw))
  .route("/", api)
  .all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

let websocket: unknown;

if ("Bun" in globalThis) {
  const { serveStatic, upgradeWebSocket, websocket: bunWs } = await import("hono/bun");
  websocket = bunWs;
  (app as unknown as { websocket?: unknown }).websocket = bunWs;

  app.get(
    "/gateway",
    async (c, next) => {
      const session = await auth.api.getSession({
        headers: c.req.raw.headers,
      });
      const user = session?.user;
      c.set(
        "gatewayCookieUser",
        user
          ? {
              id: user.id,
              username: user.username ?? null,
              name: user.name,
              image: user.image ?? null,
              isBot: user.isBot,
              status: user.status,
              customStatus: user.customStatus ?? null,
            }
          : null,
      );
      await next();
    },
    upgradeWebSocket((c) => {
      const cookieUser = c.get("gatewayCookieUser") ?? null;
      let socketId: string | null = null;

      return {
        onOpen(_event, ws) {
          socketId = gatewayHub.handleConnect(
            {
              send: (data) => ws.send(data),
              close: (code, reason) => ws.close(code, reason),
            },
            cookieUser,
          );
        },
        onMessage(event) {
          if (!socketId) return;
          const raw =
            typeof event.data === "string"
              ? event.data
              : event.data instanceof ArrayBuffer
                ? new TextDecoder().decode(event.data)
                : ArrayBuffer.isView(event.data)
                  ? new TextDecoder().decode(event.data)
                  : "";
          void gatewayHub.handleMessage(socketId, raw);
        },
        onClose() {
          if (socketId) {
            void gatewayHub.handleDisconnect(socketId);
            socketId = null;
          }
        },
      };
    }),
  );

  app.use("*", pwaStaticHeaders());
  app.use("*", serveStatic({ root: "./dist" }));
  app.get("*", serveStatic({ path: "./dist/index.html" }));
}

export { websocket };
export type AppType = typeof api;
export default app;
