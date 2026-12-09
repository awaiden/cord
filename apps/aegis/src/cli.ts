#!/usr/bin/env node
import { createModBot, DEV_MODBOT_TOKEN } from "./index";

if (process.env.MODBOT_DISABLED === "true") {
  console.log("[Aegis] Disabled via MODBOT_DISABLED=true");
  process.exit(0);
}

const port = process.env.PORT ?? "3000";
const baseUrl = process.env.CORD_API_URL ?? `http://127.0.0.1:${port}`;
const gatewayUrl = process.env.CORD_GATEWAY_URL;
const token =
  process.env.AEGIS_TOKEN ??
  process.env.MODBOT_TOKEN ??
  (process.env.MODBOT_ALLOW_DEV_TOKEN !== "false" ? DEV_MODBOT_TOKEN : "");

if (!token) {
  console.error("[Aegis] Missing MODBOT_TOKEN environment variable");
  process.exit(1);
}

const bot = await createModBot({
  token,
  baseUrl,
  gatewayUrl,
});

bot.onError((err) => {
  console.error("[Aegis] Error:", err.message);
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("[Aegis] Disconnecting...");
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
        `[Aegis] Ready as @${ready.user.username ?? ready.user.name} (${ready.user.id}) in ${ready.guildIds.length} server(s) via ${baseUrl}`,
      );
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("4004")) {
        console.error(
          "[Aegis] Authentication failed (4004). Run `bun run db:seed` or set a valid MODBOT_TOKEN.",
        );
        process.exit(1);
      }
      const delay = Math.min(10_000, 1000 * 2 ** attempt);
      attempt += 1;
      console.warn(`[Aegis] Connection attempt failed (${msg}); retrying in ${delay}ms...`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

void startWithRetry();
