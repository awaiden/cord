export {
  GatewayIntents,
  GatewayOpcode,
  INTENT_CATALOG,
  type DispatchPayload,
  type GatewayEventMap,
  type GatewayEventName,
  type GuildMemberAddEvent,
  type GuildMemberRemoveEvent,
  type GuildMemberUpdateEvent,
  type MessageDeleteEvent,
  type MessageReactionEvent,
  type PresenceUpdateEvent,
  type ReadyDispatchData,
  type SlashCommandInteraction,
  type TypingStartEvent,
  type UserStatus,
} from "@cord/shared/gateway";

export {
  ALL_PERMISSIONS,
  DEFAULT_EVERYONE_PERMISSIONS,
  hasPermission,
  PERMISSION_CATALOG,
  PermissionFlags,
  parsePermissions,
  serializePermissions,
} from "@cord/shared/permissions";

export type {
  AttachmentDto,
  BotCommandDto,
  BotCommandOptionDto,
  BotDto,
  BotSelfDto,
  ChannelDto,
  ChannelOverwriteDto,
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

export {
  buildPollPayload,
  defineCommand,
  POLL_NUMBER_EMOJIS,
  SlashCommandBuilder,
  type SlashCommandDefinition,
  type SlashCommandOptionDefinition,
} from "./builders";

export {
  CordBotClient,
  type CommandContext,
  type CordBotClientOptions,
  type SlashCommandHandler,
} from "./client";

export {
  CordGatewayClient,
  deriveGatewayUrl,
  type CordGatewayClientOptions,
  type GatewayConnectionState,
  type WebSocketFactory,
  type WebSocketLike,
} from "./gateway";

export {
  CordRestClient,
  CordRestError,
  normalizeBotToken,
  type CordRestClientOptions,
  type CreateChannelInput,
  type CreateGuildEventInput,
  type CreateInviteInput,
  type CreateRoleInput,
  type GuildBanDto,
  type GuildInviteDto,
  type InvitePreviewDto,
  type SendMessageInput,
  type UpdateChannelInput,
  type UpdateGuildEventInput,
  type UpdateGuildInput,
  type UpdateProfileInput,
  type UpdateRoleInput,
  type UpsertChannelOverwriteInput,
} from "./rest";
