import { Hono } from "hono";
import { hasPermission, PermissionFlags } from "@cord/shared/permissions";
import { BadRequestError, ForbiddenError } from "../../common/errors";
import { gatewayHub } from "../../gateway/runtime";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import { permissionsService } from "../permissions/permissions.service";

const DEFAULT_ICE_SERVERS: Array<{ urls: string | string[]; username?: string; credential?: string }> =
  [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

function getIceServers() {
  const raw = process.env.VOICE_ICE_SERVERS_JSON?.trim();
  if (!raw) return DEFAULT_ICE_SERVERS;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fall back to default STUN servers if env var is malformed
  }
  return DEFAULT_ICE_SERVERS;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    lower === "localhost" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }

  // IPv6 ULA / link-local
  if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80:")) {
    return true;
  }

  return false;
}

function validateAudioUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BadRequestError("Invalid audio URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new BadRequestError("Audio URL must use http or https");
  }
  if (isBlockedHostname(url.hostname)) {
    throw new BadRequestError("Audio URL host is not allowed");
  }
  return url;
}

async function fetchWithSafeRedirects(initialUrl: URL, rangeHeader?: string): Promise<Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop < 4; hop += 1) {
    const headers = new Headers({
      "User-Agent": "CordVoiceProxy/1.0",
    });
    if (rangeHeader) {
      headers.set("Range", rangeHeader);
    }

    const res = await fetch(currentUrl.toString(), {
      headers,
      redirect: "manual",
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        return res;
      }
      currentUrl = validateAudioUrl(new URL(location, currentUrl).toString());
      continue;
    }

    return res;
  }

  throw new BadRequestError("Too many redirects while fetching audio");
}

export const voiceRoutes = new Hono<{ Variables: AuthVariables }>()
  .use("*", requireAuth)
  .get("/ice-servers", (c) => {
    return c.json({ iceServers: getIceServers() });
  })
  .get("/audio-proxy", async (c) => {
    const rawUrl = c.req.query("url");
    if (!rawUrl) {
      throw new BadRequestError("Missing url query parameter");
    }

    const targetUrl = validateAudioUrl(rawUrl);
    const rangeHeader = c.req.header("range");
    const upstream = await fetchWithSafeRedirects(targetUrl, rangeHeader);

    if (!upstream.ok && upstream.status !== 206) {
      return c.json(
        { error: `Upstream audio returned ${upstream.status}` },
        upstream.status >= 400 && upstream.status < 600 ? (upstream.status as 400) : 502,
      );
    }

    const headers = new Headers();
    const contentType = upstream.headers.get("content-type") ?? "audio/mpeg";
    headers.set("Content-Type", contentType);
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) headers.set("Content-Length", contentLength);
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) headers.set("Content-Range", contentRange);
    const acceptRanges = upstream.headers.get("accept-ranges");
    if (acceptRanges) headers.set("Accept-Ranges", acceptRanges);
    headers.set("Cache-Control", "no-store");

    return new Response(upstream.body, {
      status: upstream.status,
      headers,
    });
  })
  .post("/channels/:channelId/disconnect/:userId", async (c) => {
    const actor = c.get("user");
    const channelId = c.req.param("channelId");
    const targetUserId = c.req.param("userId");

    const access = await permissionsService.getChannelPermissions(channelId, actor.id);
    if (!access.channel.guildId || access.channel.type !== "voice") {
      throw new BadRequestError("Channel is not a guild voice channel");
    }

    const canModerate =
      actor.id === targetUserId ||
      hasPermission(access.permissions, PermissionFlags.MUTE_MEMBERS) ||
      hasPermission(access.permissions, PermissionFlags.DEAFEN_MEMBERS) ||
      hasPermission(access.permissions, PermissionFlags.MANAGE_CHANNELS) ||
      hasPermission(access.permissions, PermissionFlags.ADMINISTRATOR);

    if (!canModerate) {
      throw new ForbiddenError("Missing permission to disconnect voice participants");
    }

    await gatewayHub.evictUserFromGuildVoice(access.channel.guildId, targetUserId);
    return c.json({ ok: true });
  });
