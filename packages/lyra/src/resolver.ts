import { execFile } from "node:child_process";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { VoiceTrackDto } from "@cord/bot-sdk";
import { generateId } from "@cord/shared/id";
import { findStation } from "./stations";

const execFileAsync = promisify(execFile);

const YOUTUBE_HOST_RE = /(^|\.)(youtube\.com|youtu\.be)$/i;
const SOUNDCLOUD_HOST_RE = /(^|\.)(soundcloud\.com|snd\.sc)$/i;
const YOUTUBE_AUTH_RE = /sign in to confirm|not a bot|--cookies/i;

let cachedCookiesBase64: string | null = null;
let cachedCookiesPath: string | null = null;

function isHttpUrl(input: string): boolean {
  try {
    const parsed = new URL(input);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isYouTubeUrl(input: string): boolean {
  try {
    const parsed = new URL(input);
    return YOUTUBE_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

function isSoundCloudUrl(input: string): boolean {
  try {
    const parsed = new URL(input);
    return SOUNDCLOUD_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

function isYouTubeAuthError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return YOUTUBE_AUTH_RE.test(message);
}

function getYtDlpCookieArgs(): string[] {
  const filePath = process.env.YT_DLP_COOKIES_FILE?.trim();
  if (filePath) {
    return ["--cookies", filePath];
  }

  const base64 = process.env.YT_DLP_COOKIES_BASE64?.trim();
  if (base64) {
    if (cachedCookiesBase64 !== base64 || !cachedCookiesPath) {
      const targetPath = join(tmpdir(), "lyra-yt-cookies.txt");
      const decoded = Buffer.from(base64, "base64").toString("utf8");
      writeFileSync(targetPath, decoded, { mode: 0o600 });
      cachedCookiesBase64 = base64;
      cachedCookiesPath = targetPath;
    }
    return ["--cookies", cachedCookiesPath];
  }

  return [];
}

async function runYtDlp(
  queryArg: string,
  fallbackTitle: string,
  source: "youtube" | "soundcloud",
  requestedBy: VoiceTrackDto["requestedBy"],
  includeCookies: boolean,
): Promise<VoiceTrackDto> {
  const args = [
    "-f",
    "bestaudio[protocol^=http][ext!=m3u8]/bestaudio[protocol^=http]/bestaudio",
    "--dump-single-json",
    "--no-playlist",
    "--no-warnings",
    ...(includeCookies ? getYtDlpCookieArgs() : []),
    queryArg,
  ];

  try {
    const { stdout } = await execFileAsync("yt-dlp", args, {
      timeout: 20_000,
      maxBuffer: 4 * 1024 * 1024,
    });

    const parsed = JSON.parse(stdout) as {
      entries?: Array<Record<string, unknown>>;
      title?: string;
      url?: string;
      duration?: number;
      uploader?: string;
      thumbnail?: string;
    };

    const entry = Array.isArray(parsed.entries) ? (parsed.entries[0] ?? parsed) : parsed;
    const streamUrl = typeof entry.url === "string" ? entry.url : null;
    if (!streamUrl) {
      throw new Error("Could not extract playable audio stream from yt-dlp.");
    }

    return {
      id: generateId(),
      title: typeof entry.title === "string" ? entry.title : fallbackTitle,
      url: streamUrl,
      source,
      durationSec: typeof entry.duration === "number" ? Math.round(entry.duration) : null,
      author: typeof entry.uploader === "string" ? entry.uploader : null,
      thumbnailUrl: typeof entry.thumbnail === "string" ? entry.thumbnail : null,
      requestedBy,
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      throw new Error(
        "`yt-dlp` is not installed on the server. Try a built-in station (`/stations` or `/play lofi`) or a direct audio URL (`.mp3`, `.ogg`, `.wav`).",
      );
    }
    throw err instanceof Error ? err : new Error("Failed to resolve audio");
  }
}

export async function resolveTrack(
  rawQuery: string,
  requestedBy: VoiceTrackDto["requestedBy"],
): Promise<VoiceTrackDto> {
  const query = rawQuery.trim();
  if (!query) {
    throw new Error("Please provide a song name, station (`lofi`), or audio URL.");
  }

  const station = findStation(query);
  if (station) {
    return {
      id: generateId(),
      title: station.name,
      url: station.url,
      source: "station",
      durationSec: null,
      author: "SomaFM Radio",
      thumbnailUrl: null,
      requestedBy,
    };
  }

  if (isHttpUrl(query)) {
    if (isYouTubeUrl(query)) {
      try {
        return await runYtDlp(query, query, "youtube", requestedBy, true);
      } catch (err) {
        if (isYouTubeAuthError(err)) {
          throw new Error(
            "YouTube requires authentication from this server IP. Set `YT_DLP_COOKIES_BASE64` on the server, or try searching by song name (falls back to SoundCloud), a SoundCloud URL, or a built-in station (`/stations`).",
          );
        }
        throw err;
      }
    }

    if (isSoundCloudUrl(query)) {
      return runYtDlp(query, query, "soundcloud", requestedBy, false);
    }

    const urlObj = new URL(query);
    const filename = urlObj.pathname.split("/").filter(Boolean).pop() ?? urlObj.hostname;
    return {
      id: generateId(),
      title: decodeURIComponent(filename),
      url: query,
      source: "direct",
      durationSec: null,
      author: urlObj.hostname,
      thumbnailUrl: null,
      requestedBy,
    };
  }

  try {
    return await runYtDlp(`ytsearch1:${query}`, query, "youtube", requestedBy, true);
  } catch (err) {
    if (isYouTubeAuthError(err)) {
      try {
        return await runYtDlp(`scsearch1:${query}`, query, "soundcloud", requestedBy, false);
      } catch (scErr) {
        const scMsg = scErr instanceof Error ? scErr.message : String(scErr);
        throw new Error(
          `YouTube requires authentication from this server IP, and SoundCloud fallback failed: ${scMsg}`,
        );
      }
    }
    throw err;
  }
}
