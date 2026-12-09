import type { CordBotClient } from "@cord/bot-sdk";

export interface AutoResponderRule {
  id: string;
  trigger: string;
  response: string;
  matchType: "contains" | "exact";
}

export interface MiloGuildConfig {
  welcomeEnabled: boolean;
  welcomeChannelId: string | null;
  welcomeMessage: string;
  autoRoleId: string | null;
  disabledCommands: string[];
  autoResponders: AutoResponderRule[];
}

export const DEFAULT_MILO_GUILD_CONFIG: MiloGuildConfig = {
  welcomeEnabled: true,
  welcomeChannelId: null,
  welcomeMessage:
    "👋 Welcome to **{server}**, {user}! Try `/ping`, `/serverinfo`, `/poll`, or `/help` to test bot commands.",
  autoRoleId: null,
  disabledCommands: [],
  autoResponders: [],
};

export function normalizeMiloGuildConfig(raw: Record<string, unknown> | null | undefined): MiloGuildConfig {
  const input = raw ?? {};
  return {
    welcomeEnabled:
      typeof input.welcomeEnabled === "boolean"
        ? input.welcomeEnabled
        : DEFAULT_MILO_GUILD_CONFIG.welcomeEnabled,
    welcomeChannelId:
      typeof input.welcomeChannelId === "string" && input.welcomeChannelId.trim()
        ? input.welcomeChannelId.trim()
        : null,
    welcomeMessage:
      typeof input.welcomeMessage === "string" && input.welcomeMessage.trim()
        ? input.welcomeMessage.trim().slice(0, 1000)
        : DEFAULT_MILO_GUILD_CONFIG.welcomeMessage,
    autoRoleId:
      typeof input.autoRoleId === "string" && input.autoRoleId.trim()
        ? input.autoRoleId.trim()
        : null,
    disabledCommands: Array.isArray(input.disabledCommands)
      ? Array.from(
          new Set(
            input.disabledCommands
              .filter((c): c is string => typeof c === "string")
              .map((c) => c.trim().toLowerCase())
              .filter(Boolean),
          ),
        )
      : [],
    autoResponders: Array.isArray(input.autoResponders)
      ? input.autoResponders
          .filter(
            (r): r is AutoResponderRule =>
              typeof r === "object" &&
              r !== null &&
              typeof (r as AutoResponderRule).trigger === "string" &&
              typeof (r as AutoResponderRule).response === "string",
          )
          .map((r) => ({
            id: typeof r.id === "string" && r.id ? r.id : crypto.randomUUID(),
            trigger: r.trigger.trim().slice(0, 100),
            response: r.response.trim().slice(0, 1000),
            matchType: (r.matchType === "exact" ? "exact" : "contains") as "contains" | "exact",
          }))
          .filter((r) => r.trigger.length > 0 && r.response.length > 0)
      : [],
  };
}

export class MiloConfigStore {
  private readonly cache = new Map<string, { config: MiloGuildConfig; expiresAt: number }>();
  private readonly ttlMs: number;

  constructor(
    private readonly bot: CordBotClient,
    ttlMs = 30_000,
  ) {
    this.ttlMs = ttlMs;
  }

  async get(guildId: string): Promise<MiloGuildConfig> {
    const cached = this.cache.get(guildId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.config;
    }

    try {
      const res = await this.bot.rest.getGuildConfig<Record<string, unknown>>(guildId);
      const normalized = normalizeMiloGuildConfig(res.config);
      this.cache.set(guildId, { config: normalized, expiresAt: Date.now() + this.ttlMs });
      return normalized;
    } catch {
      return { ...DEFAULT_MILO_GUILD_CONFIG };
    }
  }

  async set(guildId: string, patch: Partial<MiloGuildConfig>): Promise<MiloGuildConfig> {
    const current = await this.get(guildId);
    const next = normalizeMiloGuildConfig({ ...current, ...patch });
    await this.bot.rest.setGuildConfig(guildId, next as unknown as Record<string, unknown>);
    this.cache.set(guildId, { config: next, expiresAt: Date.now() + this.ttlMs });
    return next;
  }
}
