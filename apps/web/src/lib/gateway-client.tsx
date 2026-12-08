import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  type DispatchPayload,
  type GatewayOutgoingMessage,
  GatewayOpcode,
  type UserStatus,
} from "@cord/shared/gateway";
import { useSession } from "./auth-client";

interface TypingUser {
  userId: string;
  name: string;
  username: string | null;
  expiresAt: number;
}

interface GatewayContextValue {
  connectionState: "connecting" | "connected" | "disconnected";
  presences: Record<string, UserStatus>;
  getStatus: (userId: string, fallback?: UserStatus) => UserStatus;
  getTypingUsers: (channelId: string) => TypingUser[];
  sendTyping: (channelId: string) => void;
  updatePresence: (status: UserStatus, customStatus?: string | null) => void;
}

const GatewayContext = createContext<GatewayContextValue>({
  connectionState: "disconnected",
  presences: {},
  getStatus: (_id, fallback = "offline") => fallback,
  getTypingUsers: () => [],
  sendTyping: () => {},
  updatePresence: () => {},
});

export function GatewayProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const wsRef = useRef<WebSocket | null>(null);
  const lastTypingSentRef = useRef<Record<string, number>>({});

  const [connectionState, setConnectionState] = useState<
    "connecting" | "connected" | "disconnected"
  >("disconnected");
  const [presences, setPresences] = useState<Record<string, UserStatus>>({});
  const [typingByChannel, setTypingByChannel] = useState<Record<string, TypingUser[]>>({});

  // Periodically prune expired typing indicators
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setTypingByChannel((prev) => {
        let changed = false;
        const next: Record<string, TypingUser[]> = {};
        for (const [chId, list] of Object.entries(prev)) {
          const filtered = list.filter((u) => u.expiresAt > now);
          if (filtered.length !== list.length) changed = true;
          if (filtered.length > 0) next[chId] = filtered;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      wsRef.current?.close();
      wsRef.current = null;
      setConnectionState("disconnected");
      return;
    }

    let closedByCleanup = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;

    function handleDispatch(msg: DispatchPayload) {
      const data = msg.d as Record<string, unknown>;

      switch (msg.t) {
        case "READY": {
          setConnectionState("connected");
          const initialPresences = data.presences as Record<string, UserStatus> | undefined;
          if (initialPresences) {
            setPresences(initialPresences);
          }
          break;
        }

        case "PRESENCE_UPDATE": {
          const targetId = data.userId as string | undefined;
          const status = data.status as UserStatus | undefined;
          if (targetId && status) {
            setPresences((prev) => ({ ...prev, [targetId]: status }));
          }
          void queryClient.invalidateQueries({ queryKey: ["friends"] });
          void queryClient.invalidateQueries({ queryKey: ["dms"] });
          break;
        }

        case "TYPING_START": {
          const channelId = data.channelId as string | undefined;
          const typingUserId = data.userId as string | undefined;
          if (!channelId || !typingUserId || typingUserId === userId) break;
          const entry: TypingUser = {
            userId: typingUserId,
            name: (data.name as string | undefined) ?? "Someone",
            username: (data.username as string | null | undefined) ?? null,
            expiresAt: Date.now() + 6000,
          };
          setTypingByChannel((prev) => {
            const list = (prev[channelId] ?? []).filter((u) => u.userId !== typingUserId);
            return { ...prev, [channelId]: [...list, entry] };
          });
          break;
        }

        case "MESSAGE_CREATE":
        case "MESSAGE_UPDATE":
        case "MESSAGE_DELETE":
        case "MESSAGE_REACTION_ADD":
        case "MESSAGE_REACTION_REMOVE": {
          const channelId = data.channelId as string | undefined;
          if (channelId) {
            void queryClient.invalidateQueries({ queryKey: ["messages", channelId] });
            void queryClient.invalidateQueries({ queryKey: ["pins", channelId] });
          }
          if (msg.t === "MESSAGE_CREATE" && channelId) {
            const authorId = data.authorId as string | undefined;
            if (authorId) {
              setTypingByChannel((prev) => {
                const list = prev[channelId];
                if (!list) return prev;
                const filtered = list.filter((u) => u.userId !== authorId);
                return { ...prev, [channelId]: filtered };
              });
            }
          }
          void queryClient.invalidateQueries({ queryKey: ["dms"] });
          break;
        }

        case "GUILD_CREATE":
        case "GUILD_UPDATE":
        case "GUILD_DELETE": {
          void queryClient.invalidateQueries({ queryKey: ["guilds"] });
          const guildId = (data.guildId ?? data.id) as string | undefined;
          if (guildId) {
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId] });
          }
          break;
        }

        case "GUILD_MEMBER_ADD":
        case "GUILD_MEMBER_UPDATE":
        case "GUILD_MEMBER_REMOVE":
        case "GUILD_BAN_ADD": {
          const guildId = data.guildId as string | undefined;
          if (guildId) {
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "members"] });
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "channels"] });
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "commands"] });
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "bans"] });
          }
          break;
        }

        case "ROLE_CREATE":
        case "ROLE_UPDATE":
        case "ROLE_DELETE": {
          const guildId = data.guildId as string | undefined;
          if (guildId) {
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId] });
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "channels"] });
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "members"] });
          }
          break;
        }

        case "CHANNEL_CREATE":
        case "CHANNEL_UPDATE":
        case "CHANNEL_DELETE": {
          const guildId = data.guildId as string | undefined;
          if (guildId) {
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "channels"] });
          }
          void queryClient.invalidateQueries({ queryKey: ["dms"] });
          break;
        }

        case "FRIEND_UPDATE": {
          void queryClient.invalidateQueries({ queryKey: ["friends"] });
          break;
        }

        case "DM_CHANNEL_CREATE": {
          void queryClient.invalidateQueries({ queryKey: ["dms"] });
          break;
        }

        case "GUILD_EVENT_CREATE":
        case "GUILD_EVENT_UPDATE":
        case "GUILD_EVENT_DELETE":
        case "GUILD_EVENT_RSVP_UPDATE": {
          const guildId = data.guildId as string | undefined;
          if (guildId) {
            void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "events"] });
          }
          break;
        }
      }
    }

    function connect() {
      if (closedByCleanup) return;
      setConnectionState("connecting");
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${window.location.host}/gateway`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as GatewayOutgoingMessage;
          if (msg.op === GatewayOpcode.HELLO) {
            reconnectAttempt = 0;
            ws.send(JSON.stringify({ op: GatewayOpcode.IDENTIFY, d: {} }));
            if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
            heartbeatTimer = window.setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ op: GatewayOpcode.HEARTBEAT, d: Date.now() }));
              }
            }, msg.d.heartbeatInterval);
          } else if (msg.op === GatewayOpcode.DISPATCH) {
            handleDispatch(msg);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (heartbeatTimer !== null) {
          window.clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        setConnectionState("disconnected");
        if (!closedByCleanup) {
          const delay = Math.min(15_000, 1000 * 2 ** reconnectAttempt);
          reconnectAttempt += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };
    }

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [session?.user?.id, queryClient]);

  const sendTyping = useCallback((channelId: string) => {
    const now = Date.now();
    const last = lastTypingSentRef.current[channelId] ?? 0;
    if (now - last < 3000) return;
    lastTypingSentRef.current[channelId] = now;

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          op: GatewayOpcode.TYPING_START,
          d: { channelId },
        }),
      );
    }
  }, []);

  const updatePresence = useCallback((status: UserStatus, customStatus?: string | null) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          op: GatewayOpcode.PRESENCE_UPDATE,
          d: { status, customStatus },
        }),
      );
    }
  }, []);

  const getStatus = useCallback(
    (userId: string, fallback: UserStatus = "offline"): UserStatus => {
      return presences[userId] ?? fallback;
    },
    [presences],
  );

  const getTypingUsers = useCallback(
    (channelId: string) => typingByChannel[channelId] ?? [],
    [typingByChannel],
  );

  return (
    <GatewayContext.Provider
      value={{
        connectionState,
        presences,
        getStatus,
        getTypingUsers,
        sendTyping,
        updatePresence,
      }}
    >
      {children}
    </GatewayContext.Provider>
  );
}

export function useGateway() {
  return useContext(GatewayContext);
}
