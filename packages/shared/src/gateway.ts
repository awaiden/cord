import type {
  BotCommandDto,
  ChannelDto,
  GuildDto,
  GuildEventDto,
  MessageDto,
  RoleDto,
  UserSummaryDto,
  VoiceMediaStateDto,
  VoiceSignalData,
  VoiceStateDto,
} from "./types";

export const GatewayOpcode = {
  DISPATCH: 0,
  HEARTBEAT: 1,
  IDENTIFY: 2,
  PRESENCE_UPDATE: 3,
  TYPING_START: 4,
  VOICE_STATE_UPDATE: 5,
  VOICE_SIGNAL: 6,
  VOICE_MEDIA_STATE: 7,
  HELLO: 10,
  HEARTBEAT_ACK: 11,
} as const;

export type GatewayOpcodeValue = (typeof GatewayOpcode)[keyof typeof GatewayOpcode];

export const GatewayIntents = {
  GUILDS: 1 << 0,
  GUILD_MEMBERS: 1 << 1,
  GUILD_MESSAGES: 1 << 2,
  GUILD_MESSAGE_REACTIONS: 1 << 3,
  GUILD_SCHEDULED_EVENTS: 1 << 4,
  DIRECT_MESSAGES: 1 << 5,
  PRESENCES: 1 << 6,
  GUILD_VOICE_STATES: 1 << 7,
  ALL: (1 << 8) - 1,
} as const;

export interface IntentCatalogItem {
  key: keyof typeof GatewayIntents;
  bit: number;
  label: string;
  description: string;
}

export const INTENT_CATALOG: IntentCatalogItem[] = [
  {
    key: "GUILDS",
    bit: GatewayIntents.GUILDS,
    label: "Guilds & Channels",
    description: "Receive guild, channel, and role create/update/delete events.",
  },
  {
    key: "GUILD_MEMBERS",
    bit: GatewayIntents.GUILD_MEMBERS,
    label: "Guild Members",
    description: "Receive member join, role assignment, kick, and ban events.",
  },
  {
    key: "GUILD_MESSAGES",
    bit: GatewayIntents.GUILD_MESSAGES,
    label: "Guild Messages",
    description: "Receive message create/update/delete and typing events in guilds.",
  },
  {
    key: "GUILD_MESSAGE_REACTIONS",
    bit: GatewayIntents.GUILD_MESSAGE_REACTIONS,
    label: "Message Reactions",
    description: "Receive reaction add and remove events.",
  },
  {
    key: "GUILD_SCHEDULED_EVENTS",
    bit: GatewayIntents.GUILD_SCHEDULED_EVENTS,
    label: "Scheduled Events",
    description: "Receive scheduled event and RSVP updates.",
  },
  {
    key: "DIRECT_MESSAGES",
    bit: GatewayIntents.DIRECT_MESSAGES,
    label: "Direct Messages",
    description: "Receive direct message channel and message events.",
  },
  {
    key: "PRESENCES",
    bit: GatewayIntents.PRESENCES,
    label: "Member Presences",
    description: "Receive live online/idle/dnd/offline presence updates.",
  },
  {
    key: "GUILD_VOICE_STATES",
    bit: GatewayIntents.GUILD_VOICE_STATES,
    label: "Voice States",
    description: "Receive voice channel join, leave, mute/deafen, and music state updates.",
  },
];

export type UserStatus = "online" | "idle" | "dnd" | "offline";

export type GatewayEventName =
  | "READY"
  | "INTERACTION_CREATE"
  | "GUILD_CREATE"
  | "GUILD_UPDATE"
  | "GUILD_DELETE"
  | "GUILD_MEMBER_ADD"
  | "GUILD_MEMBER_UPDATE"
  | "GUILD_MEMBER_REMOVE"
  | "GUILD_BAN_ADD"
  | "ROLE_CREATE"
  | "ROLE_UPDATE"
  | "ROLE_DELETE"
  | "CHANNEL_CREATE"
  | "CHANNEL_UPDATE"
  | "CHANNEL_DELETE"
  | "MESSAGE_CREATE"
  | "MESSAGE_UPDATE"
  | "MESSAGE_DELETE"
  | "MESSAGE_REACTION_ADD"
  | "MESSAGE_REACTION_REMOVE"
  | "TYPING_START"
  | "PRESENCE_UPDATE"
  | "FRIEND_UPDATE"
  | "DM_CHANNEL_CREATE"
  | "GUILD_EVENT_CREATE"
  | "GUILD_EVENT_UPDATE"
  | "GUILD_EVENT_DELETE"
  | "GUILD_EVENT_RSVP_UPDATE"
  | "BOT_COMMANDS_UPDATE"
  | "VOICE_STATE_UPDATE"
  | "VOICE_SIGNAL"
  | "VOICE_MEDIA_STATE";

export interface ReadyDispatchData {
  user: {
    id: string;
    username: string | null;
    name: string;
    isBot: boolean;
    status: UserStatus;
    customStatus: string | null;
  };
  guildIds: string[];
  dmChannelIds: string[];
  presences?: Record<string, UserStatus>;
  voiceStates?: Record<string, VoiceStateDto[]>;
  voiceMediaStates?: Record<string, VoiceMediaStateDto>;
}

export interface SlashCommandInteraction {
  id: string;
  type: "slash_command";
  guildId: string;
  channelId: string;
  commandId: string;
  commandName: string;
  botId: string;
  botUserId: string;
  args: Record<string, string>;
  invocationMessageId: string;
  user: UserSummaryDto;
}

export interface GuildMemberAddEvent {
  guildId: string;
  userId: string;
  user?: UserSummaryDto;
}

export interface GuildMemberUpdateEvent {
  guildId: string;
  userId: string;
  roleIds?: string[];
}

export interface GuildMemberRemoveEvent {
  guildId: string;
  userId: string;
}

export interface MessageDeleteEvent {
  id: string;
  channelId: string;
  guildId?: string | null;
}

export interface MessageReactionEvent {
  channelId: string;
  messageId: string;
  userId: string;
  emoji: string;
}

export interface TypingStartEvent {
  channelId: string;
  userId: string;
  name: string;
  username: string | null;
}

export interface PresenceUpdateEvent {
  userId: string;
  status: UserStatus;
  customStatus?: string | null;
}

export interface GatewayEventMap {
  READY: ReadyDispatchData;
  INTERACTION_CREATE: SlashCommandInteraction;
  GUILD_CREATE: GuildDto;
  GUILD_UPDATE: GuildDto;
  GUILD_DELETE: { id: string; guildId?: string };
  GUILD_MEMBER_ADD: GuildMemberAddEvent;
  GUILD_MEMBER_UPDATE: GuildMemberUpdateEvent;
  GUILD_MEMBER_REMOVE: GuildMemberRemoveEvent;
  GUILD_BAN_ADD: { guildId: string; userId: string };
  ROLE_CREATE: { guildId: string; role: RoleDto };
  ROLE_UPDATE: { guildId: string; role: RoleDto };
  ROLE_DELETE: { guildId: string; roleId: string };
  CHANNEL_CREATE: ChannelDto;
  CHANNEL_UPDATE: ChannelDto;
  CHANNEL_DELETE: { id: string; guildId: string | null };
  MESSAGE_CREATE: MessageDto;
  MESSAGE_UPDATE: MessageDto;
  MESSAGE_DELETE: MessageDeleteEvent;
  MESSAGE_REACTION_ADD: MessageReactionEvent;
  MESSAGE_REACTION_REMOVE: MessageReactionEvent;
  TYPING_START: TypingStartEvent;
  PRESENCE_UPDATE: PresenceUpdateEvent;
  FRIEND_UPDATE: Record<string, unknown>;
  DM_CHANNEL_CREATE: Record<string, unknown>;
  GUILD_EVENT_CREATE: { guildId: string; event: GuildEventDto };
  GUILD_EVENT_UPDATE: { guildId: string; event: GuildEventDto };
  GUILD_EVENT_DELETE: { guildId: string; eventId: string };
  GUILD_EVENT_RSVP_UPDATE: { guildId: string; eventId: string; userId: string; status: string };
  BOT_COMMANDS_UPDATE: { botId: string; guildId: string | null; commands: BotCommandDto[] };
  VOICE_STATE_UPDATE: {
    guildId: string;
    channelId: string | null;
    userId: string;
    selfMute: boolean;
    selfDeaf: boolean;
    joinedAt?: string;
    user?: UserSummaryDto;
  };
  VOICE_SIGNAL: {
    channelId: string;
    fromUserId: string;
    signal: VoiceSignalData;
  };
  VOICE_MEDIA_STATE: {
    guildId: string;
    channelId: string;
    state: VoiceMediaStateDto | null;
  };
}

export interface HelloPayload {
  op: typeof GatewayOpcode.HELLO;
  d: {
    heartbeatInterval: number;
  };
}

export interface HeartbeatPayload {
  op: typeof GatewayOpcode.HEARTBEAT;
  d?: number | null;
}

export interface HeartbeatAckPayload {
  op: typeof GatewayOpcode.HEARTBEAT_ACK;
}

export interface IdentifyPayload {
  op: typeof GatewayOpcode.IDENTIFY;
  d?: {
    token?: string;
    intents?: number;
  };
}

export interface PresenceUpdatePayload {
  op: typeof GatewayOpcode.PRESENCE_UPDATE;
  d: {
    status: UserStatus;
    customStatus?: string | null;
  };
}

export interface TypingStartPayload {
  op: typeof GatewayOpcode.TYPING_START;
  d: {
    channelId: string;
  };
}

export interface VoiceStateUpdatePayload {
  op: typeof GatewayOpcode.VOICE_STATE_UPDATE;
  d: {
    guildId: string | null;
    channelId: string | null;
    selfMute?: boolean;
    selfDeaf?: boolean;
  };
}

export interface VoiceSignalPayload {
  op: typeof GatewayOpcode.VOICE_SIGNAL;
  d: {
    targetUserId: string;
    channelId: string;
    signal: VoiceSignalData;
  };
}

export interface VoiceMediaStatePayload {
  op: typeof GatewayOpcode.VOICE_MEDIA_STATE;
  d: {
    guildId: string;
    channelId: string;
    state: VoiceMediaStateDto | null;
  };
}

export interface DispatchPayload<T = unknown> {
  op: typeof GatewayOpcode.DISPATCH;
  t: GatewayEventName;
  s: number;
  d: T;
}

export type GatewayIncomingMessage =
  | HeartbeatPayload
  | IdentifyPayload
  | PresenceUpdatePayload
  | TypingStartPayload
  | VoiceStateUpdatePayload
  | VoiceSignalPayload
  | VoiceMediaStatePayload;

export type GatewayOutgoingMessage = HelloPayload | HeartbeatAckPayload | DispatchPayload;
