import type { UserStatus } from "./gateway";

export interface UserSummaryDto {
  id: string;
  name: string;
  username: string | null;
  image?: string | null;
  isBot: boolean;
  bio?: string | null;
  status?: UserStatus;
  customStatus?: string | null;
  liveStatus?: UserStatus;
}

export interface GuildDto {
  id: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  ownerId: string;
  systemChannelId: string | null;
  createdAt: string;
}

export interface RoleDto {
  id: string;
  guildId: string;
  name: string;
  color: string;
  position: number;
  permissions: string;
  hoist: boolean;
  mentionable: boolean;
  isEveryone: boolean;
  managedBotId: string | null;
}

export interface ChannelOverwriteDto {
  id: string;
  channelId: string;
  targetType: "role" | "member";
  targetId: string;
  allow: string;
  deny: string;
}

export interface ChannelDto {
  id: string;
  guildId: string | null;
  parentId: string | null;
  type: "category" | "text" | "announcement" | "voice" | "dm" | "group_dm";
  name: string;
  topic: string | null;
  position: number;
  ownerId: string | null;
  lastMessageId: string | null;
  permissions: string;
  overwrites: ChannelOverwriteDto[];
  unread: boolean;
}

export interface MemberDto {
  guildId: string;
  userId: string;
  nickname: string | null;
  joinedAt: string;
  roleIds: string[];
  liveStatus: UserStatus;
  user: UserSummaryDto;
}

export interface AttachmentDto {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url: string;
}

export interface ReactionDto {
  emoji: string;
  count: number;
  me: boolean;
}

export interface MessageDto {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  type: "default" | "system" | "slash_command";
  replyToId: string | null;
  pinned: boolean;
  editedAt: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  author: UserSummaryDto;
  attachments: AttachmentDto[];
  reactions: ReactionDto[];
  replyTo: {
    id: string;
    content: string;
    author: {
      id: string;
      name: string;
      username: string | null;
      isBot: boolean;
    };
  } | null;
}

export interface GuildEventDto {
  id: string;
  guildId: string;
  channelId: string | null;
  creatorId: string;
  name: string;
  description: string | null;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  status: "scheduled" | "active" | "completed" | "canceled";
  creator: { id: string; name: string; username: string | null } | null;
  channel: { id: string; name: string } | null;
  rsvpCount: number;
  interestedByMe: boolean;
}

export interface BotCommandOptionDto {
  name: string;
  description: string;
  required?: boolean;
}

export interface BotCommandDto {
  id: string;
  botApplicationId: string;
  guildId: string | null;
  name: string;
  description: string;
  optionsSchema: BotCommandOptionDto[];
  bot?: {
    id: string;
    name: string;
    botUserId: string;
    botUser: UserSummaryDto;
  } | null;
}

export interface BotDto {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  botUserId: string;
  tokenPrefix?: string;
  intents: number;
  publicBot: boolean;
  redirectUris?: string[];
  dashboardUrl?: string | null;
  oauthClientSecretPrefix?: string | null;
  botUser: UserSummaryDto;
  commands?: BotCommandDto[];
}

export interface OAuth2GuildDto {
  id: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  ownerId: string;
  permissions: string;
  canManage: boolean;
  botInstalled: boolean;
}

export interface OAuth2AuthorizeInfoDto {
  bot: {
    id: string;
    name: string;
    description: string | null;
    botUserId: string;
    publicBot: boolean;
    botUser: UserSummaryDto;
  };
  scopes: string[];
  redirectUri: string;
  state: string | null;
  requestedGuildId: string | null;
  requestedPermissions: string;
  guilds: OAuth2GuildDto[];
}

export interface BotSelfDto {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  botUserId: string;
  intents: number;
  publicBot: boolean;
  redirectUris?: string[];
  dashboardUrl?: string | null;
  oauthClientSecretPrefix?: string | null;
  botUser: UserSummaryDto;
  commands: BotCommandDto[];
}

export interface FriendItemDto {
  id: string;
  status: "pending" | "accepted" | "blocked";
  createdAt: string;
  user: UserSummaryDto & { liveStatus: UserStatus };
}

export interface FriendListDto {
  friends: FriendItemDto[];
  incoming: FriendItemDto[];
  outgoing: FriendItemDto[];
  blocked: FriendItemDto[];
}

export interface DmChannelDto {
  id: string;
  type: "dm" | "group_dm";
  name: string;
  ownerId: string | null;
  lastMessageId: string | null;
  unread: boolean;
  recipients: Array<UserSummaryDto & { liveStatus: UserStatus }>;
}

export interface VoiceStateDto {
  userId: string;
  guildId: string;
  channelId: string;
  selfMute: boolean;
  selfDeaf: boolean;
  joinedAt: string;
  user: UserSummaryDto;
}

export type VoiceSignalData =
  | { type: "offer" | "answer"; sdp: string }
  | {
      type: "ice-candidate";
      candidate: {
        candidate: string;
        sdpMid?: string | null;
        sdpMLineIndex?: number | null;
        usernameFragment?: string | null;
      };
    };

export interface VoiceTrackDto {
  id: string;
  title: string;
  url: string;
  source: "direct" | "youtube" | "soundcloud" | "station";
  durationSec: number | null;
  author?: string | null;
  thumbnailUrl?: string | null;
  requestedBy: {
    id: string;
    name: string;
    username: string | null;
  };
}

export interface VoiceMediaStateDto {
  guildId: string;
  channelId: string;
  botUserId: string;
  status: "playing" | "paused" | "stopped";
  track: VoiceTrackDto | null;
  queue: VoiceTrackDto[];
  startedAtMs: number | null;
  positionSec: number;
  volume: number;
  loopMode: "off" | "track" | "queue";
  updatedAt: string;
}
