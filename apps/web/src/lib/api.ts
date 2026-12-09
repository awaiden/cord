import { hc } from "hono/client";
import type { AppType } from "@server/index";

export const api = hc<AppType>("/");

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const headers = new Headers(init?.headers);
  if (!isFormData && init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    credentials: "include",
    ...init,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: string; message?: string };
      if (errBody.error) message = errBody.error;
      else if (errBody.message) message = errBody.message;
    } catch {
      // Ignore parse error
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export type {
  AttachmentDto,
  BotCommandDto,
  BotCommandOptionDto,
  BotDto,
  BotSelfDto,
  ChannelDto,
  ChannelOverwriteDto,
  DmChannelDto,
  FriendItemDto,
  FriendListDto,
  GuildDto,
  GuildEventDto,
  MemberDto,
  MessageDto,
  ReactionDto,
  RoleDto,
  UserSummaryDto,
  VoiceMediaStateDto,
  VoiceSignalData,
  VoiceStateDto,
  VoiceTrackDto,
} from "@cord/shared/types";
