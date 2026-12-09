#!/usr/bin/env node
import { createMusicBot, DEV_MUSICBOT_TOKEN } from "./index";

if (process.env.MUSICBOT_DISABLED === "true") {
  console.log("[Lyra] Disabled via MUSICBOT_DISABLED=true");
  process.exit(0);
}

const port = process.env.PORT ?? "3000";
const baseUrl = process.env.CORD_API_URL ?? `http://127.0.0.1:${port}`;
const gatewayUrl = process.env.CORD_GATEWAY_URL;
const token =
  process.env.LYRA_TOKEN ??
  process.env.MUSICBOT_TOKEN ??
  (process.env.MUSICBOT_ALLOW_DEV_TOKEN !== "false" ? DEV_MUSICBOT_TOKEN : "");

if (!token) {
  console.error("[Lyra] Missing MUSICBOT_TOKEN environment variable");
  process.exit(1);
}

const bot = await createMusicBot({
  token,
  baseUrl,
  gatewayUrl,
});

bot.onError((err) => {
  console.error("[Lyra] Error:", err.message);
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("[Lyra] Disconnecting...");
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
        `[Lyra] Ready as @${ready.user.username ?? ready.user.name} (${ready.user.id}) in ${ready.guildIds.length} server(s) via ${baseUrl}`,
      );
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("4004")) {
        console.error(
          "[Lyra] Authentication failed (4004). Run `bun run db:seed` or set a valid MUSICBOT_TOKEN.",
        );
        process.exit(1);
      }
      const delay = Math.min(10_000, 1000 * 2 ** attempt);
      attempt += 1;
      console.warn(`[Lyra] Connection attempt failed (${msg}); retrying in ${delay}ms...`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

void startWithRetry();