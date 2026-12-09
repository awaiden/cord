import {
  type GatewayEventName,
  type GatewayIncomingMessage,
  GatewayIntents,
  GatewayOpcode,
  type UserStatus,
} from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import type { VoiceMediaStateDto, VoiceStateDto } from "@cord/shared/types";

export interface GatewayTransport {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export interface GatewayUserSummary {
  id: string;
  username: string | null;
  name: string;
  image?: string | null;
  isBot: boolean;
  status: UserStatus;
  customStatus: string | null;
}

export interface GatewaySocketContext {
  id: string;
  transport: GatewayTransport;
  cookieUser: GatewayUserSummary | null;
  userId: string | null;
  user: GatewayUserSummary | null;
  isBot: boolean;
  intents: number;
  status: UserStatus;
  customStatus: string | null;
  lastHeartbeatAt: number;
  identified: boolean;
  messageQueue: Promise<void>;
}

export interface GatewayDeps {
  resolveBotToken: (token: string) => Promise<{
    user: GatewayUserSummary;
    botIntents: number;
  } | null>;
  getReadyPayload: (userId: string) => Promise<{
    user: GatewayUserSummary;
    guildIds: string[];
    dmChannelIds: string[];
  }>;
  getGuildMemberIds: (guildId: string) => Promise<string[]>;
  getChannelRecipientScope: (
    channelId: string,
    senderUserId?: string,
  ) => Promise<{
    allowed: boolean;
    guildId: string | null;
    recipientIds: string[];
  }>;
  getRelatedUserIds: (userId: string) => Promise<string[]>;
  updateUserStatus: (userId: string, status: UserStatus, customStatus?: string | null) => Promise<void>;
  canJoinVoiceChannel: (
    channelId: string,
    userId: string,
  ) => Promise<{ allowed: boolean; canSpeak: boolean; guildId: string | null }>;
}

export interface GatewayEventEnvelope {
  event: GatewayEventName;
  data: unknown;
  guildId?: string | null;
  channelId?: string | null;
  intent: number;
}

export type GatewayEventListener = (envelope: GatewayEventEnvelope) => void | Promise<void>;

export function createGatewayHub(
  deps: GatewayDeps,
  options?: { heartbeatIntervalMs?: number; staleTimeoutMs?: number },
) {
  const heartbeatIntervalMs = options?.heartbeatIntervalMs ?? 30_000;
  const staleTimeoutMs = options?.staleTimeoutMs ?? 70_000;

  const sockets = new Map<string, GatewaySocketContext>();
  const socketsByUser = new Map<string, Set<string>>();
  const activeStatuses = new Map<string, UserStatus>();
  const voiceStatesByChannel = new Map<string, Map<string, VoiceStateDto>>();
  const activeVoiceByUser = new Map<
    string,
    { socketId: string; guildId: string; channelId: string }
  >();
  const voiceMediaByChannel = new Map<string, VoiceMediaStateDto>();
  const listeners = new Set<GatewayEventListener>();
  let sequence = 0;

  function nextSeq(): number {
    sequence += 1;
    return sequence;
  }

  function safeSend(transport: GatewayTransport, payload: unknown) {
    try {
      transport.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing sockets
    }
  }

  function emitToListeners(envelope: GatewayEventEnvelope) {
    for (const listener of listeners) {
      try {
        void listener(envelope);
      } catch (err) {
        console.error("[Gateway] Listener error:", err);
      }
    }
  }

  function sendToUsers(
    userIds: Iterable<string>,
    event: GatewayEventName,
    data: unknown,
    intent: number,
    excludeSocketId?: string,
  ) {
    const seq = nextSeq();
    const payload = { op: GatewayOpcode.DISPATCH, t: event, s: seq, d: data };
    const sentSockets = new Set<string>();

    for (const userId of userIds) {
      const sockIds = socketsByUser.get(userId);
      if (!sockIds) continue;
      for (const sockId of sockIds) {
        if (sockId === excludeSocketId || sentSockets.has(sockId)) continue;
        const ctx = sockets.get(sockId);
        if (!ctx || !ctx.identified) continue;
        if (ctx.isBot && intent !== 0 && (ctx.intents & intent) === 0) continue;
        sentSockets.add(sockId);
        safeSend(ctx.transport, payload);
      }
    }
  }

  async function broadcastPresence(
    user: GatewayUserSummary,
    status: UserStatus,
    customStatus: string | null,
  ) {
    const relatedIds = await deps.getRelatedUserIds(user.id);
    const targets = new Set<string>([user.id, ...relatedIds]);
    sendToUsers(
      targets,
      "PRESENCE_UPDATE",
      {
        userId: user.id,
        status,
        customStatus,
        user: {
          id: user.id,
          username: user.username,
          name: user.name,
          isBot: user.isBot,
        },
      },
      GatewayIntents.PRESENCES,
    );
  }

  async function leaveVoiceForUser(userId: string, expectedSocketId?: string) {
    const active = activeVoiceByUser.get(userId);
    if (!active) return;
    if (expectedSocketId && active.socketId !== expectedSocketId) return;

    activeVoiceByUser.delete(userId);
    const channelMap = voiceStatesByChannel.get(active.channelId);
    const prevState = channelMap?.get(userId);
    if (channelMap) {
      channelMap.delete(userId);
      if (channelMap.size === 0) {
        voiceStatesByChannel.delete(active.channelId);
      }
    }

    const mediaState = voiceMediaByChannel.get(active.channelId);
    if (mediaState && mediaState.botUserId === userId) {
      voiceMediaByChannel.delete(active.channelId);
      await dispatchToGuild(
        active.guildId,
        "VOICE_MEDIA_STATE",
        { guildId: active.guildId, channelId: active.channelId, state: null },
        GatewayIntents.GUILD_VOICE_STATES,
      );
    }

    await dispatchToGuild(
      active.guildId,
      "VOICE_STATE_UPDATE",
      {
        guildId: active.guildId,
        channelId: null,
        userId,
        selfMute: prevState?.selfMute ?? false,
        selfDeaf: prevState?.selfDeaf ?? false,
      },
      GatewayIntents.GUILD_VOICE_STATES,
    );
  }

  function getVoiceSnapshotForGuilds(guildIds: string[]) {
    const guildSet = new Set(guildIds);
    const voiceStates: Record<string, VoiceStateDto[]> = {};
    for (const [channelId, members] of voiceStatesByChannel.entries()) {
      const list: VoiceStateDto[] = [];
      for (const state of members.values()) {
        if (guildSet.has(state.guildId)) {
          list.push(state);
        }
      }
      if (list.length > 0) {
        voiceStates[channelId] = list;
      }
    }

    const voiceMediaStates: Record<string, VoiceMediaStateDto> = {};
    for (const [channelId, media] of voiceMediaByChannel.entries()) {
      if (guildSet.has(media.guildId)) {
        voiceMediaStates[channelId] = media;
      }
    }

    return { voiceStates, voiceMediaStates };
  }

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const ctx of sockets.values()) {
      if (now - ctx.lastHeartbeatAt > staleTimeoutMs) {
        ctx.transport.close(4000, "Heartbeat timeout");
        void handleDisconnect(ctx.id);
      }
    }
  }, Math.max(5_000, Math.floor(heartbeatIntervalMs / 2)));

  if (typeof cleanupTimer === "object" && "unref" in cleanupTimer) {
    cleanupTimer.unref();
  }

  function handleConnect(
    transport: GatewayTransport,
    cookieUser: GatewayUserSummary | null = null,
  ): string {
    const id = generateId();
    const ctx: GatewaySocketContext = {
      id,
      transport,
      cookieUser,
      userId: null,
      user: null,
      isBot: false,
      intents: GatewayIntents.ALL,
      status: "online",
      customStatus: null,
      lastHeartbeatAt: Date.now(),
      identified: false,
      messageQueue: Promise.resolve(),
    };
    sockets.set(id, ctx);

    safeSend(transport, {
      op: GatewayOpcode.HELLO,
      d: { heartbeatInterval: heartbeatIntervalMs },
    });

    return id;
  }

  function handleMessage(socketId: string, raw: string): Promise<void> {
    const ctx = sockets.get(socketId);
    if (!ctx) return Promise.resolve();
    const next = ctx.messageQueue.then(() => processMessage(socketId, raw));
    ctx.messageQueue = next.catch(() => {});
    return next;
  }

  async function processMessage(socketId: string, raw: string) {
    const ctx = sockets.get(socketId);
    if (!ctx) return;

    let msg: GatewayIncomingMessage;
    try {
      msg = JSON.parse(raw) as GatewayIncomingMessage;
    } catch {
      ctx.transport.close(4002, "Invalid JSON payload");
      await handleDisconnect(socketId);
      return;
    }

    if (msg.op === GatewayOpcode.HEARTBEAT) {
      ctx.lastHeartbeatAt = Date.now();
      safeSend(ctx.transport, { op: GatewayOpcode.HEARTBEAT_ACK });
      return;
    }

    if (msg.op === GatewayOpcode.IDENTIFY) {
      let resolvedUser: GatewayUserSummary | null = null;
      let isBot = false;
      let intents = GatewayIntents.ALL;

      const token = msg.d?.token?.trim();
      if (token) {
        const cleanToken = token.startsWith("Bot ") ? token.slice(4).trim() : token;
        const botMatch = await deps.resolveBotToken(cleanToken);
        if (!botMatch) {
          ctx.transport.close(4004, "Authentication failed");
          await handleDisconnect(socketId);
          return;
        }
        resolvedUser = botMatch.user;
        isBot = true;
        intents =
          typeof msg.d?.intents === "number"
            ? msg.d.intents & botMatch.botIntents
            : botMatch.botIntents;
      } else if (ctx.cookieUser) {
        resolvedUser = ctx.cookieUser;
        isBot = ctx.cookieUser.isBot;
        intents = GatewayIntents.ALL;
      } else {
        ctx.transport.close(4004, "Authentication required");
        await handleDisconnect(socketId);
        return;
      }

      ctx.userId = resolvedUser.id;
      ctx.user = resolvedUser;
      ctx.isBot = isBot;
      ctx.intents = intents;
      ctx.status = resolvedUser.status === "offline" ? "online" : resolvedUser.status;
      ctx.customStatus = resolvedUser.customStatus;
      ctx.identified = true;
      ctx.lastHeartbeatAt = Date.now();

      let userSockets = socketsByUser.get(resolvedUser.id);
      const wasOffline = !userSockets || userSockets.size === 0;
      if (!userSockets) {
        userSockets = new Set();
        socketsByUser.set(resolvedUser.id, userSockets);
      }
      userSockets.add(socketId);
      activeStatuses.set(resolvedUser.id, ctx.status);

      const readyData = await deps.getReadyPayload(resolvedUser.id);
      const voiceSnapshot = getVoiceSnapshotForGuilds(readyData.guildIds);
      safeSend(ctx.transport, {
        op: GatewayOpcode.DISPATCH,
        t: "READY",
        s: nextSeq(),
        d: {
          ...readyData,
          presences: getPresenceMap(),
          voiceStates: voiceSnapshot.voiceStates,
          voiceMediaStates: voiceSnapshot.voiceMediaStates,
        },
      });

      if (wasOffline) {
        await broadcastPresence(resolvedUser, ctx.status, ctx.customStatus);
      }
      return;
    }

    if (!ctx.identified || !ctx.userId || !ctx.user) {
      ctx.transport.close(4003, "Not authenticated");
      await handleDisconnect(socketId);
      return;
    }

    if (msg.op === GatewayOpcode.PRESENCE_UPDATE) {
      const nextStatus = msg.d.status;
      const nextCustomStatus =
        msg.d.customStatus === undefined ? ctx.customStatus : msg.d.customStatus;
      ctx.status = nextStatus;
      ctx.customStatus = nextCustomStatus;
      activeStatuses.set(ctx.userId, nextStatus);
      await deps.updateUserStatus(ctx.userId, nextStatus, nextCustomStatus);
      await broadcastPresence(ctx.user, nextStatus, nextCustomStatus);
      return;
    }

    if (msg.op === GatewayOpcode.TYPING_START) {
      const channelId = msg.d.channelId;
      const scope = await deps.getChannelRecipientScope(channelId, ctx.userId);
      if (!scope.allowed) return;
      const intent = scope.guildId
        ? GatewayIntents.GUILD_MESSAGES
        : GatewayIntents.DIRECT_MESSAGES;
      sendToUsers(
        scope.recipientIds,
        "TYPING_START",
        {
          channelId,
          guildId: scope.guildId,
          userId: ctx.userId,
          username: ctx.user.username,
          name: ctx.user.name,
          timestamp: Date.now(),
        },
        intent,
        socketId,
      );
      return;
    }

    if (msg.op === GatewayOpcode.VOICE_STATE_UPDATE) {
      const targetChannelId = msg.d.channelId;
      if (!targetChannelId) {
        await leaveVoiceForUser(ctx.userId);
        return;
      }

      const access = await deps.canJoinVoiceChannel(targetChannelId, ctx.userId);
      if (!access.allowed || !access.guildId) return;

      const existing = activeVoiceByUser.get(ctx.userId);
      if (existing && existing.channelId !== targetChannelId) {
        await leaveVoiceForUser(ctx.userId);
      }

      const selfDeaf = Boolean(msg.d.selfDeaf);
      const selfMute = !access.canSpeak ? true : Boolean(msg.d.selfMute);

      let channelMap = voiceStatesByChannel.get(targetChannelId);
      if (!channelMap) {
        channelMap = new Map();
        voiceStatesByChannel.set(targetChannelId, channelMap);
      }

      const prevState = channelMap.get(ctx.userId);
      const nextState: VoiceStateDto = {
        userId: ctx.userId,
        guildId: access.guildId,
        channelId: targetChannelId,
        selfMute,
        selfDeaf,
        joinedAt: prevState?.joinedAt ?? new Date().toISOString(),
        user: {
          id: ctx.user.id,
          name: ctx.user.name,
          username: ctx.user.username,
          image: ctx.user.image ?? null,
          isBot: ctx.user.isBot,
          status: ctx.status,
          customStatus: ctx.customStatus,
        },
      };

      channelMap.set(ctx.userId, nextState);
      activeVoiceByUser.set(ctx.userId, {
        socketId,
        guildId: access.guildId,
        channelId: targetChannelId,
      });

      await dispatchToGuild(
        access.guildId,
        "VOICE_STATE_UPDATE",
        nextState,
        GatewayIntents.GUILD_VOICE_STATES,
      );
      return;
    }

    if (msg.op === GatewayOpcode.VOICE_SIGNAL) {
      const senderVoice = activeVoiceByUser.get(ctx.userId);
      const targetVoice = activeVoiceByUser.get(msg.d.targetUserId);
      if (
        !senderVoice ||
        !targetVoice ||
        senderVoice.channelId !== msg.d.channelId ||
        targetVoice.channelId !== msg.d.channelId
      ) {
        return;
      }

      const targetSocket = sockets.get(targetVoice.socketId);
      if (!targetSocket || !targetSocket.identified) return;

      safeSend(targetSocket.transport, {
        op: GatewayOpcode.DISPATCH,
        t: "VOICE_SIGNAL",
        s: nextSeq(),
        d: {
          channelId: msg.d.channelId,
          fromUserId: ctx.userId,
          signal: msg.d.signal,
        },
      });
      return;
    }

    if (msg.op === GatewayOpcode.VOICE_MEDIA_STATE) {
      const senderVoice = activeVoiceByUser.get(ctx.userId);
      if (!senderVoice || senderVoice.channelId !== msg.d.channelId) {
        return;
      }

      const incoming = msg.d.state;
      if (!incoming || (incoming.status === "stopped" && !incoming.track)) {
        voiceMediaByChannel.delete(msg.d.channelId);
        await dispatchToGuild(
          senderVoice.guildId,
          "VOICE_MEDIA_STATE",
          {
            guildId: senderVoice.guildId,
            channelId: msg.d.channelId,
            state: null,
          },
          GatewayIntents.GUILD_VOICE_STATES,
        );
        return;
      }

      const normalized: VoiceMediaStateDto = {
        ...incoming,
        guildId: senderVoice.guildId,
        channelId: msg.d.channelId,
        botUserId: ctx.userId,
        updatedAt: new Date().toISOString(),
      };
      voiceMediaByChannel.set(msg.d.channelId, normalized);
      await dispatchToGuild(
        senderVoice.guildId,
        "VOICE_MEDIA_STATE",
        {
          guildId: senderVoice.guildId,
          channelId: msg.d.channelId,
          state: normalized,
        },
        GatewayIntents.GUILD_VOICE_STATES,
      );
    }
  }

  async function handleDisconnect(socketId: string) {
    const ctx = sockets.get(socketId);
    if (!ctx) return;
    sockets.delete(socketId);

    if (ctx.userId) {
      await leaveVoiceForUser(ctx.userId, socketId);

      const userSockets = socketsByUser.get(ctx.userId);
      if (userSockets) {
        userSockets.delete(socketId);
        if (userSockets.size === 0) {
          socketsByUser.delete(ctx.userId);
          activeStatuses.delete(ctx.userId);
          if (ctx.user) {
            await broadcastPresence(ctx.user, "offline", ctx.customStatus);
          }
        }
      }
    }
  }

  function getPresenceMap(userIds?: string[]): Record<string, UserStatus> {
    if (!userIds) {
      return Object.fromEntries(activeStatuses.entries());
    }
    const map: Record<string, UserStatus> = {};
    for (const id of userIds) {
      map[id] = activeStatuses.get(id) ?? "offline";
    }
    return map;
  }

  async function dispatchToGuild(
    guildId: string,
    event: GatewayEventName,
    data: unknown,
    intent: number,
    channelId?: string | null,
  ) {
    let recipientIds: string[];
    if (channelId) {
      const scope = await deps.getChannelRecipientScope(channelId);
      recipientIds = scope.recipientIds;
    } else {
      recipientIds = await deps.getGuildMemberIds(guildId);
    }
    sendToUsers(recipientIds, event, data, intent);
    emitToListeners({ event, data, guildId, channelId, intent });
  }

  async function dispatchToChannel(
    channelId: string,
    event: GatewayEventName,
    data: unknown,
    intent: number,
  ) {
    const scope = await deps.getChannelRecipientScope(channelId);
    sendToUsers(scope.recipientIds, event, data, intent);
    emitToListeners({ event, data, guildId: scope.guildId, channelId, intent });
  }

  function dispatchToUsers(
    userIds: string[],
    event: GatewayEventName,
    data: unknown,
    intent = 0,
  ) {
    sendToUsers(userIds, event, data, intent);
    emitToListeners({ event, data, intent });
  }

  function onEvent(listener: GatewayEventListener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  async function evictVoiceChannel(channelId: string) {
    const channelMap = voiceStatesByChannel.get(channelId);
    if (!channelMap) return;
    const userIds = Array.from(channelMap.keys());
    for (const uid of userIds) {
      await leaveVoiceForUser(uid);
    }
  }

  async function evictUserFromGuildVoice(guildId: string, userId: string) {
    const active = activeVoiceByUser.get(userId);
    if (active && active.guildId === guildId) {
      await leaveVoiceForUser(userId);
    }
  }

  function destroy() {
    clearInterval(cleanupTimer);
    sockets.clear();
    socketsByUser.clear();
    activeStatuses.clear();
    voiceStatesByChannel.clear();
    activeVoiceByUser.clear();
    voiceMediaByChannel.clear();
    listeners.clear();
  }

  return {
    handleConnect,
    handleMessage,
    handleDisconnect,
    getPresenceMap,
    dispatchToGuild,
    dispatchToChannel,
    dispatchToUsers,
    evictVoiceChannel,
    evictUserFromGuildVoice,
    onEvent,
    destroy,
    get connectionCount() {
      return sockets.size;
    },
  };
}

export type GatewayHub = ReturnType<typeof createGatewayHub>;
