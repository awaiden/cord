import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { VoiceTrackDto } from "@cord/bot-sdk";
import { generateId } from "@cord/shared/id";
import { findStation } from "./stations";

const execFileAsync = promisify(execFile);

const YOUTUBE_HOST_RE = /(^|\.)(youtube\.com|youtu\.be)$/i;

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

async function resolveWithYtDlp(
  target: string,
  requestedBy: VoiceTrackDto["requestedBy"],
): Promise<VoiceTrackDto> {
  const queryArg = isHttpUrl(target) ? target : `ytsearch1:${target}`;
  try {
    const { stdout } = await execFileAsync(
      "yt-dlp",
      ["-f", "bestaudio", "--dump-single-json", "--no-playlist", "--no-warnings", queryArg],
      { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 },
    );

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
      title: typeof entry.title === "string" ? entry.title : target,
      url: streamUrl,
      source: "youtube",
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
    throw err instanceof Error ? err : new Error("Failed to resolve YouTube audio");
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

  if (isHttpUrl(query) && !isYouTubeUrl(query)) {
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

  return resolveWithYtDlp(query, requestedBy);
}