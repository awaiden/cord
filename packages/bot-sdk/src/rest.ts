import type {
  BotCommandDto,
  BotSelfDto,
  ChannelDto,
  GuildDto,
  GuildEventDto,
  MemberDto,
  MessageDto,
  RoleDto,
  UserSummaryDto,
} from "@cord/shared/types";
import type { SlashCommandDefinition } from "./builders";

export function normalizeBotToken(token: string): string {
  const trimmed = token.trim();
  const stripped = /^Bot\s+/i.test(trimmed) ? trimmed.replace(/^Bot\s+/i, "").trim() : trimmed;
  if (!stripped) {
    throw new Error("Cord bot token cannot be empty");
  }
  return stripped;
}

export class CordRestError extends Error {
  readonly status: number;
  readonly path: string;

  constructor(status: number, message: string, path: string) {
    super(message);
    this.name = "CordRestError";
    this.status = status;
    this.path = path;
  }
}

export interface CordRestClientOptions {
  token: string;
  baseUrl?: string;
  maxRetries?: number;
  defaultRetryDelayMs?: number;
  fetchImpl?: typeof fetch;
}

export interface SendMessageInput {
  content: string;
  replyToId?: string | null;
  attachmentIds?: string[];
  metadata?: Record<string, unknown> | null;
}

export interface CreateChannelInput {
  name: string;
  type?: "category" | "text" | "announcement";
  parentId?: string | null;
  topic?: string | null;
}

export interface CreateGuildEventInput {
  name: string;
  description?: string;
  channelId?: string | null;
  location?: string;
  startsAt: string;
  endsAt?: string | null;
}

export class CordRestClient {
  private readonly rawToken: string;
  readonly baseUrl: string;
  private readonly maxRetries: number;
  private readonly defaultRetryDelayMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: CordRestClientOptions) {
    this.rawToken = normalizeBotToken(options.token);
    this.baseUrl = (options.baseUrl ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
    this.maxRetries = options.maxRetries ?? 2;
    this.defaultRetryDelayMs = options.defaultRetryDelayMs ?? 500;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  private computeRetryDelay(res: Response, attempt: number): number {
    const retryAfter = res.headers.get("retry-after");
    if (retryAfter) {
      const secs = Number(retryAfter);
      if (Number.isFinite(secs) && secs >= 0) {
        return Math.min(5000, Math.max(50, Math.ceil(secs * 1000)));
      }
    }
    const resetEpoch = res.headers.get("x-ratelimit-reset");
    if (resetEpoch) {
      const resetMs = Number(resetEpoch) * 1000 - Date.now();
      if (Number.isFinite(resetMs) && resetMs > 0) {
        return Math.min(5000, Math.max(50, Math.ceil(resetMs)));
      }
    }
    return Math.min(5000, this.defaultRetryDelayMs * 2 ** attempt);
  }

  async request<T>(path: string, init?: RequestInit): Promise<T> {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const url = `${this.baseUrl}${normalizedPath}`;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bot ${this.rawToken}`);
      if (init?.body !== undefined && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }

      const res = await this.fetchImpl(url, {
        ...init,
        headers,
      });

      if (res.status === 429 && attempt < this.maxRetries) {
        const waitMs = this.computeRetryDelay(res, attempt);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }

      if (!res.ok) {
        let message = `Cord API error (${res.status}) on ${normalizedPath}`;
        try {
          const body = (await res.json()) as { error?: string; message?: string };
          if (body.error) message = body.error;
          else if (body.message) message = body.message;
        } catch {
          // Non-JSON error body
        }
        throw new CordRestError(res.status, message, normalizedPath);
      }

      if (res.status === 204) {
        return undefined as T;
      }

      return (await res.json()) as T;
    }

    throw new CordRestError(429, "Too Many Requests", normalizedPath);
  }

  getMe() {
    return this.request<{ user: UserSummaryDto }>("/api/me");
  }

  getBotApplication() {
    return this.request<{ bot: BotSelfDto }>("/api/bots/@me");
  }

  syncCommands(commands: SlashCommandDefinition[], guildId?: string | null) {
    return this.request<{ commands: BotCommandDto[] }>("/api/bots/@me/commands", {
      method: "PUT",
      body: JSON.stringify({
        guildId: guildId ?? undefined,
        commands: commands.map((cmd) => ({
          name: cmd.name,
          description: cmd.description,
          options: (cmd.options ?? []).map((opt) => ({
            name: opt.name,
            description: opt.description,
            required: Boolean(opt.required),
          })),
        })),
      }),
    });
  }

  listGuilds() {
    return this.request<{ guilds: GuildDto[] }>("/api/guilds");
  }

  getGuild(guildId: string) {
    return this.request<{
      guild: GuildDto;
      roles: RoleDto[];
      myRoleIds?: string[];
      permissions?: string;
    }>(`/api/guilds/${encodeURIComponent(guildId)}`);
  }

  listMembers(guildId: string) {
    return this.request<{ members: MemberDto[] }>(
      `/api/guilds/${encodeURIComponent(guildId)}/members`,
    );
  }

  kickMember(guildId: string, userId: string) {
    return this.request<{ ok: boolean }>(
      `/api/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}/kick`,
      { method: "POST" },
    );
  }

  banMember(guildId: string, userId: string, reason?: string) {
    return this.request<{ ban: unknown }>(
      `/api/guilds/${encodeURIComponent(guildId)}/bans/${encodeURIComponent(userId)}`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      },
    );
  }

  updateMemberRoles(guildId: string, userId: string, roleIds: string[]) {
    return this.request<{ roleIds: string[] }>(
      `/api/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}/roles`,
      {
        method: "PATCH",
        body: JSON.stringify({ roleIds }),
      },
    );
  }

  listChannels(guildId: string) {
    return this.request<{ channels: ChannelDto[] }>(
      `/api/guilds/${encodeURIComponent(guildId)}/channels`,
    );
  }

  createChannel(guildId: string, input: CreateChannelInput) {
    return this.request<{ channel: ChannelDto }>(
      `/api/guilds/${encodeURIComponent(guildId)}/channels`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  }

  listRoles(guildId: string) {
    return this.request<{ roles: RoleDto[] }>(`/api/guilds/${encodeURIComponent(guildId)}/roles`);
  }

  listEvents(guildId: string) {
    return this.request<{ events: GuildEventDto[] }>(
      `/api/guilds/${encodeURIComponent(guildId)}/events`,
    );
  }

  createEvent(guildId: string, input: CreateGuildEventInput) {
    return this.request<{ event: GuildEventDto }>(
      `/api/guilds/${encodeURIComponent(guildId)}/events`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  }

  listMessages(channelId: string, options?: { before?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (options?.before) params.set("before", options.before);
    if (options?.limit !== undefined) params.set("limit", String(options.limit));
    const qs = params.toString();
    return this.request<{ messages: MessageDto[]; hasMore: boolean; nextCursor: string | null }>(
      `/api/channels/${encodeURIComponent(channelId)}/messages${qs ? `?${qs}` : ""}`,
    );
  }

  sendMessage(channelId: string, input: string | SendMessageInput) {
    const payload: SendMessageInput = typeof input === "string" ? { content: input } : input;
    return this.request<{ message: MessageDto }>(
      `/api/channels/${encodeURIComponent(channelId)}/messages`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  }

  editMessage(channelId: string, messageId: string, content: string) {
    return this.request<{ message: MessageDto }>(
      `/api/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ content }),
      },
    );
  }

  deleteMessage(channelId: string, messageId: string) {
    return this.request<{ ok: boolean }>(
      `/api/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}`,
      { method: "DELETE" },
    );
  }

  pinMessage(channelId: string, messageId: string) {
    return this.request<{ message: MessageDto }>(
      `/api/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}/pin`,
      { method: "PUT" },
    );
  }

  unpinMessage(channelId: string, messageId: string) {
    return this.request<{ message: MessageDto }>(
      `/api/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}/pin`,
      { method: "DELETE" },
    );
  }

  addReaction(channelId: string, messageId: string, emoji: string) {
    return this.request<{ ok: boolean }>(
      `/api/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}/reactions/${encodeURIComponent(emoji)}`,
      { method: "PUT" },
    );
  }

  removeReaction(channelId: string, messageId: string, emoji: string) {
    return this.request<{ ok: boolean }>(
      `/api/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}/reactions/${encodeURIComponent(emoji)}`,
      { method: "DELETE" },
    );
  }

  sendTyping(channelId: string) {
    return this.request<{ ok: boolean }>(
      `/api/channels/${encodeURIComponent(channelId)}/messages/typing`,
      { method: "POST" },
    );
  }
}
