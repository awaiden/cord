import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, resolve } from "node:path";
import type { CordBotClient } from "@cord/bot-sdk";
import { DEFAULT_EVERYONE_PERMISSIONS } from "@cord/shared/permissions";
import type { OAuth2GuildDto, UserSummaryDto } from "@cord/shared/types";
import type { MiloConfigStore, MiloGuildConfig } from "../config";

export interface StartMiloDashboardOptions {
  bot: CordBotClient;
  configStore: MiloConfigStore;
  apiBaseUrl: string;
  cordPublicUrl?: string;
  clientId: string;
  clientSecret: string;
  port?: number;
}

const SESSION_COOKIE = "milo_session";
const STATE_COOKIE = "milo_oauth_state";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

function resolveDashboardDistDir(): string {
  const candidates = [
    resolve(import.meta.dirname, "../../../milo-dashboard/dist"),
    resolve(process.cwd(), "apps/milo-dashboard/dist"),
    resolve(process.cwd(), "../milo-dashboard/dist"),
  ];
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0]!;
}

function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function getOrigin(req: IncomingMessage): string {
  const protoHeader = req.headers["x-forwarded-proto"];
  const hostHeader = req.headers["x-forwarded-host"] ?? req.headers.host ?? "127.0.0.1:3002";
  const proto =
    typeof protoHeader === "string" && protoHeader
      ? protoHeader.split(",")[0]!.trim()
      : "http";
  const host = typeof hostHeader === "string" ? hostHeader.split(",")[0]!.trim() : "127.0.0.1:3002";
  return `${proto}://${host}`;
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function redirect(res: ServerResponse, location: string, cookies?: string[]) {
  const headers: Record<string, string | string[]> = { Location: location };
  if (cookies && cookies.length > 0) {
    headers["Set-Cookie"] = cookies;
  }
  res.writeHead(302, headers);
  res.end();
}

async function fetchOAuthUser(
  apiBaseUrl: string,
  token: string,
): Promise<{ user: UserSummaryDto; guilds: OAuth2GuildDto[] } | null> {
  const [meRes, guildsRes] = await Promise.all([
    fetch(`${apiBaseUrl}/api/oauth2/users/@me`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
    fetch(`${apiBaseUrl}/api/oauth2/users/@me/guilds`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
  ]);
  if (!meRes.ok || !guildsRes.ok) return null;
  const meData = (await meRes.json()) as { user: UserSummaryDto };
  const guildsData = (await guildsRes.json()) as { guilds: OAuth2GuildDto[] };
  return { user: meData.user, guilds: guildsData.guilds };
}

export function startMiloDashboard(options: StartMiloDashboardOptions) {
  const port = options.port ?? 3002;
  const apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
  const cordPublicUrl = (
    options.cordPublicUrl ??
    process.env.BETTER_AUTH_URL ??
    "https://cord.awaiden.com"
  ).replace(/\/+$/, "");
  const distDir = resolveDashboardDistDir();

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const pathname = url.pathname === "/" ? "/" : url.pathname.replace(/\/+$/, "");
      const method = req.method ?? "GET";
      const cookies = parseCookies(req);
      const token = cookies[SESSION_COOKIE] ?? null;
      const origin = getOrigin(req);
      const redirectUri = `${origin}/callback`;

      if (method === "GET" && pathname === "/login") {
        const state = randomBytes(16).toString("hex");
        const authUrl = new URL(`${cordPublicUrl}/oauth2/authorize`);
        authUrl.searchParams.set("client_id", options.clientId);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", "identify guilds");
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("state", state);
        return redirect(res, authUrl.toString(), [
          `${STATE_COOKIE}=${encodeURIComponent(state)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`,
        ]);
      }

      const inviteMatch = /^\/invite\/([^/]+)$/.exec(pathname);
      if (method === "GET" && inviteMatch) {
        const guildId = decodeURIComponent(inviteMatch[1]!);
        const state = randomBytes(16).toString("hex");
        const authUrl = new URL(`${cordPublicUrl}/oauth2/authorize`);
        authUrl.searchParams.set("client_id", options.clientId);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", "bot identify guilds");
        authUrl.searchParams.set("guild_id", guildId);
        authUrl.searchParams.set("permissions", DEFAULT_EVERYONE_PERMISSIONS.toString());
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("state", state);
        return redirect(res, authUrl.toString(), [
          `${STATE_COOKIE}=${encodeURIComponent(state)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`,
        ]);
      }

      if (method === "GET" && pathname === "/callback") {
        if (url.searchParams.get("error")) {
          return redirect(res, "/");
        }
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const guildId = url.searchParams.get("guild_id");
        const expectedState = cookies[STATE_COOKIE];

        if (!code || !state || !expectedState || state !== expectedState) {
          return redirect(res, "/?error=invalid_state");
        }

        const tokenRes = await fetch(`${apiBaseUrl}/api/oauth2/token`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grant_type: "authorization_code",
            code,
            client_id: options.clientId,
            client_secret: options.clientSecret,
            redirect_uri: redirectUri,
          }),
        });

        if (!tokenRes.ok) {
          return redirect(res, "/?error=token_exchange_failed");
        }

        const tokenJson = (await tokenRes.json()) as { access_token: string; expires_in: number };
        const target = guildId ? `/guilds/${encodeURIComponent(guildId)}` : "/";
        return redirect(res, target, [
          `${SESSION_COOKIE}=${encodeURIComponent(tokenJson.access_token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${tokenJson.expires_in}`,
          `${STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
        ]);
      }

      if (method === "POST" && pathname === "/logout") {
        return redirect(res, "/", [
          `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
        ]);
      }

      if (method === "GET" && pathname === "/api/me") {
        if (!token) {
          return sendJson(res, 200, { user: null, guilds: [], cordPublicUrl });
        }
        const sessionData = await fetchOAuthUser(apiBaseUrl, token);
        if (!sessionData) {
          return sendJson(res, 200, { user: null, guilds: [], cordPublicUrl });
        }
        return sendJson(res, 200, {
          user: sessionData.user,
          guilds: sessionData.guilds.filter((g) => g.canManage),
          cordPublicUrl,
        });
      }

      const guildDetailMatch = /^\/api\/guilds\/([^/]+)$/.exec(pathname);
      if (method === "GET" && guildDetailMatch) {
        if (!token) return sendJson(res, 401, { error: "Unauthorized" });
        const guildId = decodeURIComponent(guildDetailMatch[1]!);
        const sessionData = await fetchOAuthUser(apiBaseUrl, token);
        const guild = sessionData?.guilds.find((g) => g.id === guildId && g.canManage);
        if (!guild || !guild.botInstalled) {
          return sendJson(res, 403, { error: "Forbidden" });
        }

        const [config, channelsRes, guildRes] = await Promise.all([
          options.configStore.get(guildId),
          options.bot.rest.listChannels(guildId).catch(() => ({ channels: [] })),
          options.bot.rest.getGuild(guildId).catch(() => ({ roles: [] })),
        ]);

        return sendJson(res, 200, {
          guild,
          config,
          channels: channelsRes.channels.filter(
            (ch) => ch.type === "text" || ch.type === "announcement",
          ),
          roles: guildRes.roles.filter((r) => !r.isEveryone && !r.managedBotId),
        });
      }

      const configApiMatch = /^\/api\/guilds\/([^/]+)\/config$/.exec(pathname);
      if (method === "POST" && configApiMatch) {
        if (!token) return sendJson(res, 401, { error: "Unauthorized" });
        const guildId = decodeURIComponent(configApiMatch[1]!);
        const sessionData = await fetchOAuthUser(apiBaseUrl, token);
        const guild = sessionData?.guilds.find((g) => g.id === guildId && g.canManage);
        if (!guild) return sendJson(res, 403, { error: "Forbidden" });

        const raw = await readBody(req);
        const patch = JSON.parse(raw) as Partial<MiloGuildConfig>;
        const saved = await options.configStore.set(guildId, patch);
        return sendJson(res, 200, { ok: true, config: saved });
      }

      const testWelcomeMatch = /^\/api\/guilds\/([^/]+)\/test-welcome$/.exec(pathname);
      if (method === "POST" && testWelcomeMatch) {
        if (!token) return sendJson(res, 401, { error: "Unauthorized" });
        const guildId = decodeURIComponent(testWelcomeMatch[1]!);
        const sessionData = await fetchOAuthUser(apiBaseUrl, token);
        const guild = sessionData?.guilds.find((g) => g.id === guildId && g.canManage);
        if (!guild || !sessionData) return sendJson(res, 403, { error: "Forbidden" });

        const [config, guildRes] = await Promise.all([
          options.configStore.get(guildId),
          options.bot.rest.getGuild(guildId),
        ]);
        const targetChannelId = config.welcomeChannelId ?? guildRes.guild.systemChannelId;
        if (!targetChannelId) {
          return sendJson(res, 400, { error: "No welcome or system channel configured" });
        }
        const handle = sessionData.user.username
          ? `@${sessionData.user.username}`
          : sessionData.user.name;
        const formatted = config.welcomeMessage
          .replaceAll("{user}", handle)
          .replaceAll("{server}", guildRes.guild.name)
          .replaceAll("{memberCount}", "42");
        await options.bot.rest.sendMessage(targetChannelId, formatted);
        return sendJson(res, 200, { ok: true });
      }

      const announceApiMatch = /^\/api\/guilds\/([^/]+)\/announce$/.exec(pathname);
      if (method === "POST" && announceApiMatch) {
        if (!token) return sendJson(res, 401, { error: "Unauthorized" });
        const guildId = decodeURIComponent(announceApiMatch[1]!);
        const sessionData = await fetchOAuthUser(apiBaseUrl, token);
        const guild = sessionData?.guilds.find((g) => g.id === guildId && g.canManage);
        if (!guild) return sendJson(res, 403, { error: "Forbidden" });

        const raw = await readBody(req);
        const body = JSON.parse(raw) as { channelId?: string; content?: string };
        if (!body.channelId || !body.content?.trim()) {
          return sendJson(res, 400, { error: "channelId and content are required" });
        }
        await options.bot.rest.sendMessage(body.channelId, body.content.trim());
        return sendJson(res, 200, { ok: true });
      }

      // Serve built Vite + React SPA static files
      const safePath = pathname === "/" ? "/index.html" : pathname;
      const candidate = resolve(distDir, `.${safePath}`);
      if (candidate.startsWith(distDir) && existsSync(candidate)) {
        const data = await readFile(candidate);
        const mime = MIME_TYPES[extname(candidate)] ?? "application/octet-stream";
        res.writeHead(200, { "Content-Type": mime });
        res.end(data);
        return;
      }

      // SPA fallback to index.html
      const indexHtml = join(distDir, "index.html");
      if (existsSync(indexHtml)) {
        const data = await readFile(indexHtml);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(data);
        return;
      }

      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Milo Dashboard build not found. Run `bun run --filter @cord/milo-dashboard build`.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Internal Server Error";
      return sendJson(res, 500, { error: msg });
    }
  });

  server.listen(port, "0.0.0.0", () => {
    console.log(`[Milo] Dashboard listening on http://127.0.0.1:${port}`);
  });

  return {
    server,
    port,
    close: () => server.close(),
  };
}
