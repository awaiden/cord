import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { CordBotClient } from "@cord/bot-sdk";
import { DEFAULT_EVERYONE_PERMISSIONS } from "@cord/shared/permissions";
import type { OAuth2GuildDto, UserSummaryDto } from "@cord/shared/types";
import type { MiloConfigStore, MiloGuildConfig } from "../config";

export interface StartMiloDashboardOptions {
  bot: CordBotClient;
  configStore: MiloConfigStore;
  apiBaseUrl: string;
  clientId: string;
  clientSecret: string;
  port?: number;
}

const SESSION_COOKIE = "milo_session";
const STATE_COOKIE = "milo_oauth_state";
const AVAILABLE_COMMANDS = ["ping", "poll", "roll", "serverinfo", "help"];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

function getPublicOrigin(req: IncomingMessage): string {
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

function sendHtml(res: ServerResponse, status: number, html: string, headers?: Record<string, string | string[]>) {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    ...headers,
  });
  res.end(html);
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

function layout(title: string, body: string, user?: UserSummaryDto | null): string {
  return `<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — Milo Dashboard</title>
  <style>
    :root { color-scheme: dark; --bg: #0f1117; --card: #181b24; --border: #262b38; --text: #f3f4f6; --muted: #9ca3af; --primary: #5865f2; --primary-hover: #4752c4; --danger: #ef4444; --success: #10b981; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
    a { color: inherit; text-decoration: none; }
    .nav { display: flex; align-items: center; justify-content: space-between; padding: 14px 24px; border-bottom: 1px solid var(--border); background: rgba(24,27,36,0.85); backdrop-filter: blur(8px); position: sticky; top: 0; z-index: 10; }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 16px; }
    .brand img { width: 32px; height: 32px; border-radius: 50%; object-fit: cover; }
    .container { max-width: 960px; margin: 0 auto; padding: 28px 20px 64px; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 20px; margin-bottom: 16px; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 9px 16px; border-radius: 8px; font-size: 14px; font-weight: 600; border: 1px solid transparent; cursor: pointer; background: var(--primary); color: #fff; }
    .btn:hover { background: var(--primary-hover); }
    .btn-outline { background: transparent; border-color: var(--border); color: var(--text); }
    .btn-outline:hover { background: rgba(255,255,255,0.06); }
    .grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
    .muted { color: var(--muted); font-size: 13px; }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; color: var(--muted); }
    input[type="text"], select, textarea { width: 100%; padding: 9px 12px; border-radius: 8px; border: 1px solid var(--border); background: #0f1117; color: var(--text); font-size: 14px; }
    textarea { min-height: 92px; resize: vertical; font-family: inherit; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .badge { display: inline-block; font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(88,101,242,0.18); color: #a5b4fc; font-weight: 600; }
    .badge-ok { background: rgba(16,185,129,0.15); color: #6ee7b7; }
    .toast { position: fixed; bottom: 20px; right: 20px; padding: 10px 16px; border-radius: 8px; background: #1f2937; border: 1px solid var(--border); font-size: 13px; display: none; }
  </style>
</head>
<body>
  <header class="nav">
    <a href="/milo" class="brand">
      <img src="/avatars/milo.jpg" alt="Milo" onerror="this.style.display='none'" />
      <span>Milo Dashboard</span>
    </a>
    <div class="row">
      ${
        user
          ? `<span class="muted">@${escapeHtml(user.username ?? user.name)}</span>
             <form method="POST" action="/milo/logout" style="margin:0">
               <button class="btn btn-outline" type="submit">Log out</button>
             </form>`
          : `<a class="btn" href="/milo/login">Login with Cord</a>`
      }
    </div>
  </header>
  <main class="container">${body}</main>
  <div id="toast" class="toast"></div>
  <script>
    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.style.display = 'block';
      setTimeout(() => { el.style.display = 'none'; }, 3000);
    }
  </script>
</body>
</html>`;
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

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/milo", "http://127.0.0.1");
      const pathname = url.pathname.replace(/\/+$/, "") || "/milo";
      const method = req.method ?? "GET";
      const cookies = parseCookies(req);
      const token = cookies[SESSION_COOKIE] ?? null;
      const publicOrigin = getPublicOrigin(req);
      const redirectUri = `${publicOrigin}/milo/callback`;

      if (method === "GET" && pathname === "/milo/login") {
        const state = randomBytes(16).toString("hex");
        const authUrl = new URL(`${publicOrigin}/oauth2/authorize`);
        authUrl.searchParams.set("client_id", options.clientId);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", "identify guilds");
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("state", state);
        return redirect(res, authUrl.toString(), [
          `${STATE_COOKIE}=${encodeURIComponent(state)}; Path=/milo; HttpOnly; SameSite=Lax; Max-Age=600`,
        ]);
      }

      const inviteMatch = /^\/milo\/invite\/([^/]+)$/.exec(pathname);
      if (method === "GET" && inviteMatch) {
        const guildId = decodeURIComponent(inviteMatch[1]!);
        const state = randomBytes(16).toString("hex");
        const authUrl = new URL(`${publicOrigin}/oauth2/authorize`);
        authUrl.searchParams.set("client_id", options.clientId);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", "bot identify guilds");
        authUrl.searchParams.set("guild_id", guildId);
        authUrl.searchParams.set("permissions", DEFAULT_EVERYONE_PERMISSIONS.toString());
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("state", state);
        return redirect(res, authUrl.toString(), [
          `${STATE_COOKIE}=${encodeURIComponent(state)}; Path=/milo; HttpOnly; SameSite=Lax; Max-Age=600`,
        ]);
      }

      if (method === "GET" && pathname === "/milo/callback") {
        const errParam = url.searchParams.get("error");
        if (errParam) {
          return redirect(res, "/milo");
        }
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const guildId = url.searchParams.get("guild_id");
        const expectedState = cookies[STATE_COOKIE];

        if (!code || !state || !expectedState || state !== expectedState) {
          return sendHtml(
            res,
            400,
            layout("OAuth2 Error", `<div class="card"><h2>Invalid OAuth2 state</h2><p class="muted">Please try logging in again.</p><a class="btn" href="/milo/login">Retry Login</a></div>`),
          );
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
          const text = await tokenRes.text().catch(() => "");
          return sendHtml(
            res,
            400,
            layout("Token Error", `<div class="card"><h2>OAuth2 Token Exchange Failed</h2><p class="muted">${escapeHtml(text)}</p><a class="btn" href="/milo/login">Retry</a></div>`),
          );
        }

        const tokenJson = (await tokenRes.json()) as { access_token: string; expires_in: number };
        const target = guildId ? `/milo/guilds/${encodeURIComponent(guildId)}` : "/milo";
        return redirect(res, target, [
          `${SESSION_COOKIE}=${encodeURIComponent(tokenJson.access_token)}; Path=/milo; HttpOnly; SameSite=Lax; Max-Age=${tokenJson.expires_in}`,
          `${STATE_COOKIE}=; Path=/milo; HttpOnly; SameSite=Lax; Max-Age=0`,
        ]);
      }

      if (method === "POST" && pathname === "/milo/logout") {
        return redirect(res, "/milo", [
          `${SESSION_COOKIE}=; Path=/milo; HttpOnly; SameSite=Lax; Max-Age=0`,
        ]);
      }

      if (method === "GET" && pathname === "/milo") {
        if (!token) {
          return sendHtml(
            res,
            200,
            layout(
              "Welcome",
              `<div class="card" style="text-align:center; padding: 48px 24px;">
                <img src="/avatars/milo.jpg" alt="Milo" style="width:84px;height:84px;border-radius:50%;object-fit:cover;margin-bottom:16px;" onerror="this.style.display='none'" />
                <h1 style="margin:0 0 8px;">Milo Bot Dashboard</h1>
                <p class="muted" style="max-width:460px;margin:0 auto 24px;">
                  Authorize with your Cord account to configure welcome messages, auto-roles, slash commands, and announcements for your servers.
                </p>
                <a class="btn" href="/milo/login">Login with Cord</a>
              </div>`,
            ),
          );
        }

        const sessionData = await fetchOAuthUser(apiBaseUrl, token);
        if (!sessionData) {
          return redirect(res, "/milo/login", [
            `${SESSION_COOKIE}=; Path=/milo; HttpOnly; SameSite=Lax; Max-Age=0`,
          ]);
        }

        const manageable = sessionData.guilds.filter((g) => g.canManage);
        const cards =
          manageable.length === 0
            ? `<div class="card"><p class="muted">You don't manage any servers yet. Create a server in Cord first.</p></div>`
            : `<div class="grid">${manageable
                .map(
                  (g) => `<div class="card">
                    <div class="row" style="margin-bottom:10px;">
                      <strong>${escapeHtml(g.name)}</strong>
                      <span class="badge ${g.botInstalled ? "badge-ok" : ""}">${g.botInstalled ? "Milo Active" : "Not Added"}</span>
                    </div>
                    <p class="muted" style="margin:0 0 16px;">${escapeHtml(g.description ?? "Cord server")}</p>
                    ${
                      g.botInstalled
                        ? `<a class="btn" href="/milo/guilds/${encodeURIComponent(g.id)}">Manage Server</a>`
                        : `<a class="btn btn-outline" href="/milo/invite/${encodeURIComponent(g.id)}">Invite Milo</a>`
                    }
                  </div>`,
                )
                .join("")}</div>`;

        return sendHtml(
          res,
          200,
          layout(
            "Select a Server",
            `<h1 style="margin:0 0 6px;">Select a Server</h1>
             <p class="muted" style="margin:0 0 20px;">Choose a server you manage to configure Milo.</p>
             ${cards}`,
            sessionData.user,
          ),
        );
      }

      const guildPageMatch = /^\/milo\/guilds\/([^/]+)$/.exec(pathname);
      if (method === "GET" && guildPageMatch) {
        if (!token) return redirect(res, "/milo/login");
        const guildId = decodeURIComponent(guildPageMatch[1]!);
        const sessionData = await fetchOAuthUser(apiBaseUrl, token);
        if (!sessionData) return redirect(res, "/milo/login");

        const guild = sessionData.guilds.find((g) => g.id === guildId && g.canManage);
        if (!guild) {
          return sendHtml(res, 403, layout("Forbidden", `<div class="card"><h2>Access Denied</h2><p class="muted">You do not have Manage Server permission for this guild.</p><a class="btn" href="/milo">Back</a></div>`, sessionData.user));
        }
        if (!guild.botInstalled) {
          return redirect(res, `/milo/invite/${encodeURIComponent(guildId)}`);
        }

        const [config, channelsRes, guildRes] = await Promise.all([
          options.configStore.get(guildId),
          options.bot.rest.listChannels(guildId).catch(() => ({ channels: [] })),
          options.bot.rest.getGuild(guildId).catch(() => ({ roles: [] })),
        ]);

        const textChannels = channelsRes.channels.filter(
          (ch) => ch.type === "text" || ch.type === "announcement",
        );
        const assignableRoles = guildRes.roles.filter((r) => !r.isEveryone && !r.managedBotId);

        const body = `
          <div class="row" style="margin-bottom:20px;">
            <div>
              <a href="/milo" class="muted">← All Servers</a>
              <h1 style="margin:4px 0 0;">${escapeHtml(guild.name)}</h1>
            </div>
            <span class="badge badge-ok">Milo Connected</span>
          </div>

          <form id="config-form" class="card">
            <h2 style="margin:0 0 14px;font-size:17px;">Welcome & Auto-Role</h2>
            <div style="margin-bottom:14px;">
              <label style="display:flex;align-items:center;gap:8px;color:var(--text);cursor:pointer;">
                <input type="checkbox" id="welcomeEnabled" ${config.welcomeEnabled ? "checked" : ""} />
                Enable welcome messages when new members join
              </label>
            </div>
            <div style="margin-bottom:14px;">
              <label for="welcomeChannelId">Welcome Channel</label>
              <select id="welcomeChannelId">
                <option value="">Server System Channel (Default)</option>
                ${textChannels
                  .map(
                    (ch) =>
                      `<option value="${escapeHtml(ch.id)}" ${config.welcomeChannelId === ch.id ? "selected" : ""}>#${escapeHtml(ch.name)}</option>`,
                  )
                  .join("")}
              </select>
            </div>
            <div style="margin-bottom:14px;">
              <label for="welcomeMessage">Welcome Message Template <span class="muted">(supports {user}, {server}, {memberCount})</span></label>
              <textarea id="welcomeMessage">${escapeHtml(config.welcomeMessage)}</textarea>
            </div>
            <div style="margin-bottom:18px;">
              <label for="autoRoleId">Auto-Role on Join</label>
              <select id="autoRoleId">
                <option value="">None</option>
                ${assignableRoles
                  .map(
                    (r) =>
                      `<option value="${escapeHtml(r.id)}" ${config.autoRoleId === r.id ? "selected" : ""}>${escapeHtml(r.name)}</option>`,
                  )
                  .join("")}
              </select>
            </div>

            <h2 style="margin:20px 0 10px;font-size:17px;">Slash Commands</h2>
            <p class="muted" style="margin:0 0 12px;">Toggle which Milo commands are enabled in this server.</p>
            <div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
              ${AVAILABLE_COMMANDS.map((cmd) => {
                const enabled = !config.disabledCommands.includes(cmd);
                return `<label style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border:1px solid var(--border);border-radius:8px;color:var(--text);cursor:pointer;">
                  <input type="checkbox" name="cmd" value="${cmd}" ${enabled ? "checked" : ""} />
                  /${cmd}
                </label>`;
              }).join("")}
            </div>

            <button class="btn" type="submit">Save Settings</button>
          </form>

          <form id="announce-form" class="card">
            <h2 style="margin:0 0 14px;font-size:17px;">Send Announcement as Milo</h2>
            <div style="margin-bottom:12px;">
              <label for="announceChannelId">Target Channel</label>
              <select id="announceChannelId">
                ${textChannels
                  .map((ch) => `<option value="${escapeHtml(ch.id)}">#${escapeHtml(ch.name)}</option>`)
                  .join("")}
              </select>
            </div>
            <div style="margin-bottom:14px;">
              <label for="announceContent">Message</label>
              <textarea id="announceContent" placeholder="Write an announcement for your server..."></textarea>
            </div>
            <button class="btn" type="submit">Send Announcement</button>
          </form>

          <script>
            document.getElementById('config-form').addEventListener('submit', async (e) => {
              e.preventDefault();
              const disabledCommands = Array.from(document.querySelectorAll('input[name="cmd"]'))
                .filter((el) => !el.checked)
                .map((el) => el.value);
              const payload = {
                welcomeEnabled: document.getElementById('welcomeEnabled').checked,
                welcomeChannelId: document.getElementById('welcomeChannelId').value || null,
                welcomeMessage: document.getElementById('welcomeMessage').value,
                autoRoleId: document.getElementById('autoRoleId').value || null,
                disabledCommands,
              };
              const res = await fetch('/milo/api/guilds/${encodeURIComponent(guildId)}/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              });
              showToast(res.ok ? 'Settings saved!' : 'Failed to save settings');
            });

            document.getElementById('announce-form').addEventListener('submit', async (e) => {
              e.preventDefault();
              const channelId = document.getElementById('announceChannelId').value;
              const content = document.getElementById('announceContent').value.trim();
              if (!channelId || !content) return;
              const res = await fetch('/milo/api/guilds/${encodeURIComponent(guildId)}/announce', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ channelId, content }),
              });
              if (res.ok) {
                document.getElementById('announceContent').value = '';
                showToast('Announcement sent!');
              } else {
                showToast('Failed to send announcement');
              }
            });
          </script>
        `;

        return sendHtml(res, 200, layout(guild.name, body, sessionData.user));
      }

      const configApiMatch = /^\/milo\/api\/guilds\/([^/]+)\/config$/.exec(pathname);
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

      const announceApiMatch = /^\/milo\/api\/guilds\/([^/]+)\/announce$/.exec(pathname);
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

      return sendHtml(
        res,
        404,
        layout("Not Found", `<div class="card"><h2>Page Not Found</h2><a class="btn" href="/milo">Go Home</a></div>`),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Internal Server Error";
      return sendJson(res, 500, { error: msg });
    }
  });

  server.listen(port, "0.0.0.0", () => {
    console.log(`[Milo] Dashboard listening on http://127.0.0.1:${port}/milo`);
  });

  return {
    server,
    port,
    close: () => server.close(),
  };
}
