import {
  type GatewayEventMap,
  type GatewayEventName,
  GatewayIntents,
  GatewayOpcode,
  type GatewayOutgoingMessage,
  type ReadyDispatchData,
  type UserStatus,
} from "@cord/shared/gateway";
import { normalizeBotToken } from "./rest";

export type GatewayConnectionState =
  | "idle"
  | "connecting"
  | "identifying"
  | "ready"
  | "reconnecting"
  | "closed";

export interface WebSocketLike {
  readonly readyState: number;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number; reason: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

export interface CordGatewayClientOptions {
  token: string;
  baseUrl?: string;
  gatewayUrl?: string;
  intents?: number;
  autoReconnect?: boolean;
  minReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  createWebSocket?: WebSocketFactory;
}

const WS_READY_STATE_OPEN = 1;
const FATAL_CLOSE_CODES = new Set([4004]);

export function deriveGatewayUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("wss://") || trimmed.startsWith("ws://")) {
    return trimmed.endsWith("/gateway") ? trimmed : `${trimmed}/gateway`;
  }
  if (trimmed.startsWith("https://")) {
    return `wss://${trimmed.slice("https://".length)}/gateway`;
  }
  if (trimmed.startsWith("http://")) {
    return `ws://${trimmed.slice("http://".length)}/gateway`;
  }
  return `ws://${trimmed}/gateway`;
}

export class CordGatewayClient {
  private readonly rawToken: string;
  readonly gatewayUrl: string;
  readonly intents: number;
  private readonly autoReconnect: boolean;
  private readonly minReconnectDelayMs: number;
  private readonly maxReconnectDelayMs: number;
  private readonly createWebSocket: WebSocketFactory;

  private ws: WebSocketLike | null = null;
  private state: GatewayConnectionState = "idle";
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private awaitingHeartbeatAck = false;
  private reconnectAttempt = 0;
  private closedExplicitly = false;
  private lastSequence = 0;
  private readyData: ReadyDispatchData | null = null;

  private readonly eventListeners = new Map<
    GatewayEventName,
    Set<(payload: unknown) => void | Promise<void>>
  >();
  private readonly errorListeners = new Set<(err: Error) => void>();
  private readonly stateListeners = new Set<(state: GatewayConnectionState) => void>();

  constructor(options: CordGatewayClientOptions) {
    this.rawToken = normalizeBotToken(options.token);
    this.gatewayUrl =
      options.gatewayUrl ?? deriveGatewayUrl(options.baseUrl ?? "http://127.0.0.1:3000");
    this.intents = options.intents ?? GatewayIntents.ALL;
    this.autoReconnect = options.autoReconnect ?? true;
    this.minReconnectDelayMs = options.minReconnectDelayMs ?? 1000;
    this.maxReconnectDelayMs = options.maxReconnectDelayMs ?? 15_000;
    this.createWebSocket =
      options.createWebSocket ?? ((url) => new WebSocket(url) as unknown as WebSocketLike);
  }

  getState(): GatewayConnectionState {
    return this.state;
  }

  getLastSequence(): number {
    return this.lastSequence;
  }

  getReadyData(): ReadyDispatchData | null {
    return this.readyData;
  }

  private setState(next: GatewayConnectionState) {
    if (this.state === next) return;
    this.state = next;
    for (const listener of this.stateListeners) {
      listener(next);
    }
  }

  private emitError(err: Error) {
    for (const listener of this.errorListeners) {
      listener(err);
    }
  }

  on<K extends GatewayEventName>(
    event: K,
    listener: (payload: GatewayEventMap[K]) => void | Promise<void>,
  ): () => void {
    let set = this.eventListeners.get(event);
    if (!set) {
      set = new Set();
      this.eventListeners.set(event, set);
    }
    const wrapped = listener as (payload: unknown) => void | Promise<void>;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  onError(listener: (err: Error) => void): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  onStateChange(listener: (state: GatewayConnectionState) => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  private clearTimers() {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private sendRaw(payload: unknown): boolean {
    if (!this.ws || this.ws.readyState !== WS_READY_STATE_OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  private startHeartbeat(intervalMs: number) {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
    }
    this.awaitingHeartbeatAck = false;
    this.heartbeatTimer = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WS_READY_STATE_OPEN) return;
      if (this.awaitingHeartbeatAck) {
        this.ws.close(4000, "Heartbeat ACK timeout");
        return;
      }
      this.awaitingHeartbeatAck = true;
      this.sendRaw({ op: GatewayOpcode.HEARTBEAT, d: this.lastSequence });
    }, intervalMs);
  }

  private dispatchEvent(event: GatewayEventName, data: unknown) {
    const set = this.eventListeners.get(event);
    if (!set) return;
    for (const listener of set) {
      Promise.resolve(listener(data)).catch((err: unknown) => {
        this.emitError(err instanceof Error ? err : new Error(String(err)));
      });
    }
  }

  connect(): Promise<ReadyDispatchData> {
    this.closedExplicitly = false;
    this.clearTimers();

    return new Promise<ReadyDispatchData>((resolveReady, rejectReady) => {
      let initialResolved = false;

      const openSocket = (isReconnect: boolean) => {
        if (this.closedExplicitly) return;
        this.setState(isReconnect ? "reconnecting" : "connecting");

        const socket = this.createWebSocket(this.gatewayUrl);
        this.ws = socket;

        socket.onmessage = (evt) => {
          const text = typeof evt.data === "string" ? evt.data : String(evt.data);
          let parsed: GatewayOutgoingMessage;
          try {
            parsed = JSON.parse(text) as GatewayOutgoingMessage;
          } catch {
            return;
          }

          if (parsed.op === GatewayOpcode.HELLO) {
            this.setState("identifying");
            this.reconnectAttempt = 0;
            this.startHeartbeat(parsed.d.heartbeatInterval);
            this.sendRaw({
              op: GatewayOpcode.IDENTIFY,
              d: {
                token: `Bot ${this.rawToken}`,
                intents: this.intents,
              },
            });
            return;
          }

          if (parsed.op === GatewayOpcode.HEARTBEAT_ACK) {
            this.awaitingHeartbeatAck = false;
            return;
          }

          if (parsed.op === GatewayOpcode.DISPATCH) {
            this.lastSequence = parsed.s;
            if (parsed.t === "READY") {
              const ready = parsed.d as ReadyDispatchData;
              this.readyData = ready;
              this.setState("ready");
              if (!initialResolved) {
                initialResolved = true;
                resolveReady(ready);
              }
            }
            this.dispatchEvent(parsed.t, parsed.d);
          }
        };

        socket.onerror = () => {
          this.emitError(new Error(`WebSocket connection error (${this.gatewayUrl})`));
        };

        socket.onclose = (closeEvt) => {
          if (this.heartbeatTimer !== null) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
          }

          const fatal = FATAL_CLOSE_CODES.has(closeEvt.code);
          if (fatal) {
            const authErr = new Error(
              `Gateway authentication failed (${closeEvt.code}: ${closeEvt.reason || "Invalid bot token"})`,
            );
            this.closedExplicitly = true;
            this.setState("closed");
            this.emitError(authErr);
            if (!initialResolved) {
              initialResolved = true;
              rejectReady(authErr);
            }
            return;
          }

          if (this.closedExplicitly || !this.autoReconnect) {
            this.setState("closed");
            if (!initialResolved) {
              initialResolved = true;
              rejectReady(
                new Error(
                  `Gateway closed before READY (${closeEvt.code}: ${closeEvt.reason || "closed"})`,
                ),
              );
            }
            return;
          }

          this.setState("reconnecting");
          const delay = Math.min(
            this.maxReconnectDelayMs,
            this.minReconnectDelayMs * 2 ** this.reconnectAttempt,
          );
          this.reconnectAttempt += 1;
          this.reconnectTimer = setTimeout(() => openSocket(true), delay);
        };
      };

      openSocket(false);
    });
  }

  disconnect(): void {
    this.closedExplicitly = true;
    this.clearTimers();
    if (this.ws) {
      const current = this.ws;
      this.ws = null;
      current.close(1000, "Client disconnecting");
    }
    this.setState("closed");
  }

  updatePresence(status: UserStatus, customStatus?: string | null): boolean {
    return this.sendRaw({
      op: GatewayOpcode.PRESENCE_UPDATE,
      d: { status, customStatus },
    });
  }

  sendTyping(channelId: string): boolean {
    return this.sendRaw({
      op: GatewayOpcode.TYPING_START,
      d: { channelId },
    });
  }

  updateVoiceState(payload: {
    guildId: string | null;
    channelId: string | null;
    selfMute?: boolean;
    selfDeaf?: boolean;
  }): boolean {
    return this.sendRaw({
      op: GatewayOpcode.VOICE_STATE_UPDATE,
      d: payload,
    });
  }

  updateVoiceMediaState(payload: {
    guildId: string;
    channelId: string;
    state: unknown;
  }): boolean {
    return this.sendRaw({
      op: GatewayOpcode.VOICE_MEDIA_STATE,
      d: payload,
    });
  }
}
