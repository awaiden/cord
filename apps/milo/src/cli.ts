#!/usr/bin/env node
import {
  createCordBot,
  DEV_CORDBOT_TOKEN,
  getMiloConfigStore,
  MiloConfigStore,
  startMiloDashboard,
} from "./index";

if (process.env.CORDBOT_DISABLED === "true") {
  console.log("[Milo] Disabled via CORDBOT_DISABLED=true");
  process.exit(0);
}

const port = process.env.PORT ?? "3000";
const baseUrl = process.env.CORD_API_URL ?? `http://127.0.0.1:${port}`;
const gatewayUrl = process.env.CORD_GATEWAY_URL;
const token =
  process.env.MILO_TOKEN ??
  process.env.CORDBOT_TOKEN ??
  (process.env.CORDBOT_ALLOW_DEV_TOKEN !== "false" ? DEV_CORDBOT_TOKEN : "");

if (!token) {
  console.error("[Milo] Missing CORDBOT_TOKEN environment variable");
  process.exit(1);
}

const bot = await createCordBot({
  token,
  baseUrl,
  gatewayUrl,
});

bot.onError((err) => {
  console.error("[Milo] Error:", err.message);
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("[Milo] Disconnecting...");
  bot.disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

async function startWithRetry() {
  let attempt = 0;
  while (!shuttingDown) {
    try {
      const ready = await bot.connect();
      console.log(
        `[Milo] Ready as @${ready.user.username ?? ready.user.name} (${ready.user.id}) in ${ready.guildIds.length} server(s) via ${baseUrl}`,
      );
      const { bot: botApp } = await bot.rest.getBotApplication();
      const dashboardPort = Number(process.env.MILO_DASHBOARD_PORT ?? "3002");
      const clientSecret =
        process.env.MILO_OAUTH_CLIENT_SECRET ?? "cord_dev_milo_oauth_secret_for_local_testing";
      startMiloDashboard({
        bot,
        configStore: getMiloConfigStore(bot) ?? new MiloConfigStore(bot),
        apiBaseUrl: baseUrl,
        clientId: botApp.id,
        clientSecret,
        port: dashboardPort,
      });
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("4004")) {
        console.error(
          "[Milo] Authentication failed (4004). Run `bun run db:seed` or set a valid CORDBOT_TOKEN.",
        );
        process.exit(1);
      }
      const delay = Math.min(10_000, 1000 * 2 ** attempt);
      attempt += 1;
      console.warn(`[Milo] Connection attempt failed (${msg}); retrying in ${delay}ms...`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

void startWithRetry();
