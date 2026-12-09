import {
  type GatewayEventMap,
  type GatewayEventName,
  GatewayIntents,
  type ReadyDispatchData,
  type SlashCommandInteraction,
  type UserStatus,
} from "@cord/shared/gateway";
import type { MessageDto, UserSummaryDto } from "@cord/shared/types";
import { defineCommand, type SlashCommandBuilder, type SlashCommandDefinition } from "./builders";
import { CordGatewayClient, type GatewayConnectionState, type WebSocketFactory } from "./gateway";
import { CordRestClient, type SendMessageInput } from "./rest";

export interface CommandContext {
  readonly client: CordBotClient;
  readonly rest: CordRestClient;
  readonly interaction: SlashCommandInteraction;
  readonly guildId: string;
  readonly channelId: string;
  readonly user: UserSummaryDto;
  readonly args: Record<string, string>;
  reply(content: string, options?: Omit<SendMessageInput, "content" | "replyToId">): Promise<MessageDto>;
  send(content: string, options?: Omit<SendMessageInput, "content">): Promise<MessageDto>;
  react(messageId: string, emoji: string): Promise<void>;
  deferTyping(): Promise<void>;
}

export type SlashCommandHandler = (ctx: CommandContext) => void | Promise<void>;

export interface CordBotClientOptions {
  token: string;
  baseUrl?: string;
  gatewayUrl?: string;
  intents?: number;
  syncCommandsOnReady?: boolean;
  syncGuildId?: string | null;
  autoReconnect?: boolean;
  minReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  maxRestRetries?: number;
  defaultRetryDelayMs?: number;
  fetchImpl?: typeof fetch;
  createWebSocket?: WebSocketFactory;
}

export class CordBotClient {
  readonly rest: CordRestClient;
  readonly gateway: CordGatewayClient;
  private readonly syncCommandsOnReady: boolean;
  private readonly syncGuildId: string | null | undefined;
  private readonly commands = new Map<
    string,
    { definition: SlashCommandDefinition; handler: SlashCommandHandler }
  >();
  private user: ReadyDispatchData["user"] | null = null;

  constructor(options: CordBotClientOptions) {
    this.rest = new CordRestClient({
      token: options.token,
      baseUrl: options.baseUrl,
      maxRetries: options.maxRestRetries,
      defaultRetryDelayMs: options.defaultRetryDelayMs,
      fetchImpl: options.fetchImpl,
    });

    this.gateway = new CordGatewayClient({
      token: options.token,
      baseUrl: options.baseUrl,
      gatewayUrl: options.gatewayUrl,
      intents: options.intents ?? GatewayIntents.ALL,
      autoReconnect: options.autoReconnect,
      minReconnectDelayMs: options.minReconnectDelayMs,
      maxReconnectDelayMs: options.maxReconnectDelayMs,
      createWebSocket: options.createWebSocket,
    });

    this.syncCommandsOnReady = options.syncCommandsOnReady ?? true;
    this.syncGuildId = options.syncGuildId;

    this.gateway.on("READY", async (ready) => {
      this.user = ready.user;
      if (this.syncCommandsOnReady && this.commands.size > 0) {
        await this.syncCommands(this.syncGuildId);
      }
    });

    this.gateway.on("INTERACTION_CREATE", async (interaction) => {
      if (interaction.type !== "slash_command") return;
      if (this.user && interaction.botUserId !== this.user.id) return;
      const entry = this.commands.get(interaction.commandName.toLowerCase());
      if (!entry) return;

      const ctx: CommandContext = {
        client: this,
        rest: this.rest,
        interaction,
        guildId: interaction.guildId,
        channelId: interaction.channelId,
        user: interaction.user,
        args: interaction.args,
        reply: async (content, opts) => {
          const res = await this.rest.sendMessage(interaction.channelId, {
            content,
            replyToId: interaction.invocationMessageId,
            attachmentIds: opts?.attachmentIds,
            metadata: opts?.metadata,
          });
          return res.message;
        },
        send: async (content, opts) => {
          const res = await this.rest.sendMessage(interaction.channelId, {
            content,
            replyToId: opts?.replyToId,
            attachmentIds: opts?.attachmentIds,
            metadata: opts?.metadata,
          });
          return res.message;
        },
        react: async (messageId, emoji) => {
          await this.rest.addReaction(interaction.channelId, messageId, emoji);
        },
        deferTyping: async () => {
          await this.rest.sendTyping(interaction.channelId);
        },
      };

      await entry.handler(ctx);
    });
  }

  getUser(): ReadyDispatchData["user"] | null {
    return this.user;
  }

  getState(): GatewayConnectionState {
    return this.gateway.getState();
  }

  getRegisteredCommands(): SlashCommandDefinition[] {
    return Array.from(this.commands.values()).map((c) => c.definition);
  }

  command(
    definitionOrBuilder: SlashCommandDefinition | SlashCommandBuilder,
    handler: SlashCommandHandler,
  ): this {
    const raw =
      "toJSON" in definitionOrBuilder ? definitionOrBuilder.toJSON() : definitionOrBuilder;
    const normalized = defineCommand(raw);
    this.commands.set(normalized.name, {
      definition: normalized,
      handler,
    });
    return this;
  }

  removeCommand(name: string): boolean {
    return this.commands.delete(name.trim().toLowerCase());
  }

  async registerCommand(
    definitionOrBuilder: SlashCommandDefinition | SlashCommandBuilder,
    handler: SlashCommandHandler,
    guildId?: string | null,
  ) {
    this.command(definitionOrBuilder, handler);
    if (this.gateway.getState() === "ready") {
      return this.syncCommands(guildId ?? this.syncGuildId);
    }
    return undefined;
  }

  async unregisterCommand(name: string, guildId?: string | null) {
    this.removeCommand(name);
    if (this.gateway.getState() === "ready") {
      return this.syncCommands(guildId ?? this.syncGuildId);
    }
    return undefined;
  }

  on<K extends GatewayEventName>(
    event: K,
    listener: (payload: GatewayEventMap[K]) => void | Promise<void>,
  ): () => void {
    return this.gateway.on(event, listener);
  }

  onMessage(
    listener: (message: MessageDto) => void | Promise<void>,
    options?: { includeBots?: boolean },
  ): () => void {
    const includeBots = options?.includeBots ?? false;
    return this.gateway.on("MESSAGE_CREATE", async (message) => {
      if (!includeBots && message.author.isBot) return;
      if (this.user && message.authorId === this.user.id) return;
      await listener(message);
    });
  }

  onError(listener: (err: Error) => void): () => void {
    return this.gateway.onError(listener);
  }

  async syncCommands(guildId?: string | null) {
    const defs = this.getRegisteredCommands();
    return this.rest.syncCommands(defs, guildId);
  }

  connect(): Promise<ReadyDispatchData> {
    return this.gateway.connect();
  }

  disconnect(): void {
    this.gateway.disconnect();
  }

  updatePresence(status: UserStatus, customStatus?: string | null): boolean {
    return this.gateway.updatePresence(status, customStatus);
  }

  updateVoiceState(payload: {
    guildId: string | null;
    channelId: string | null;
    selfMute?: boolean;
    selfDeaf?: boolean;
  }): boolean {
    return this.gateway.updateVoiceState(payload);
  }

  updateVoiceMediaState(payload: {
    guildId: string;
    channelId: string;
    state: unknown;
  }): boolean {
    return this.gateway.updateVoiceMediaState(payload);
  }
}
