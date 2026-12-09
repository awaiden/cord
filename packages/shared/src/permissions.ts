export const PermissionFlags = {
  VIEW_CHANNEL: 1n << 0n,
  SEND_MESSAGES: 1n << 1n,
  MANAGE_MESSAGES: 1n << 2n,
  ADD_REACTIONS: 1n << 3n,
  ATTACH_FILES: 1n << 4n,
  READ_MESSAGE_HISTORY: 1n << 5n,
  MENTION_EVERYONE: 1n << 6n,
  CREATE_INVITES: 1n << 7n,
  MANAGE_CHANNELS: 1n << 8n,
  MANAGE_ROLES: 1n << 9n,
  MANAGE_GUILD: 1n << 10n,
  KICK_MEMBERS: 1n << 11n,
  BAN_MEMBERS: 1n << 12n,
  MANAGE_EVENTS: 1n << 13n,
  MANAGE_BOTS: 1n << 14n,
  ADMINISTRATOR: 1n << 15n,
  CONNECT: 1n << 16n,
  SPEAK: 1n << 17n,
  MUTE_MEMBERS: 1n << 18n,
  DEAFEN_MEMBERS: 1n << 19n,
} as const;

export type PermissionKey = keyof typeof PermissionFlags;

export const ALL_PERMISSIONS: bigint = Object.values(PermissionFlags).reduce(
  (acc, bit) => acc | bit,
  0n,
);

export const DEFAULT_EVERYONE_PERMISSIONS: bigint =
  PermissionFlags.VIEW_CHANNEL |
  PermissionFlags.SEND_MESSAGES |
  PermissionFlags.ADD_REACTIONS |
  PermissionFlags.ATTACH_FILES |
  PermissionFlags.READ_MESSAGE_HISTORY |
  PermissionFlags.CREATE_INVITES |
  PermissionFlags.CONNECT |
  PermissionFlags.SPEAK;

export interface PermissionCatalogItem {
  key: PermissionKey;
  bit: bigint;
  label: string;
  description: string;
  category: "General" | "Text" | "Voice" | "Moderation" | "Management";
}

export const PERMISSION_CATALOG: PermissionCatalogItem[] = [
  {
    key: "VIEW_CHANNEL",
    bit: PermissionFlags.VIEW_CHANNEL,
    label: "View Channels",
    description: "Allows members to view channels by default.",
    category: "General",
  },
  {
    key: "CREATE_INVITES",
    bit: PermissionFlags.CREATE_INVITES,
    label: "Create Invite",
    description: "Allows members to invite new people to this server.",
    category: "General",
  },
  {
    key: "SEND_MESSAGES",
    bit: PermissionFlags.SEND_MESSAGES,
    label: "Send Messages",
    description: "Allows members to send messages in text channels.",
    category: "Text",
  },
  {
    key: "ADD_REACTIONS",
    bit: PermissionFlags.ADD_REACTIONS,
    label: "Add Reactions",
    description: "Allows members to add emoji reactions to messages.",
    category: "Text",
  },
  {
    key: "ATTACH_FILES",
    bit: PermissionFlags.ATTACH_FILES,
    label: "Attach Files",
    description: "Allows members to upload images and files in messages.",
    category: "Text",
  },
  {
    key: "READ_MESSAGE_HISTORY",
    bit: PermissionFlags.READ_MESSAGE_HISTORY,
    label: "Read Message History",
    description: "Allows members to read previous messages in channels.",
    category: "Text",
  },
  {
    key: "MENTION_EVERYONE",
    bit: PermissionFlags.MENTION_EVERYONE,
    label: "Mention @everyone & Roles",
    description: "Allows members to use @everyone and @here mentions.",
    category: "Text",
  },
  {
    key: "MANAGE_MESSAGES",
    bit: PermissionFlags.MANAGE_MESSAGES,
    label: "Manage Messages",
    description: "Allows members to delete messages by other members or pin messages.",
    category: "Moderation",
  },
  {
    key: "KICK_MEMBERS",
    bit: PermissionFlags.KICK_MEMBERS,
    label: "Kick Members",
    description: "Allows members to remove other members from this server.",
    category: "Moderation",
  },
  {
    key: "BAN_MEMBERS",
    bit: PermissionFlags.BAN_MEMBERS,
    label: "Ban Members",
    description: "Allows members to permanently ban other members from this server.",
    category: "Moderation",
  },
  {
    key: "MANAGE_CHANNELS",
    bit: PermissionFlags.MANAGE_CHANNELS,
    label: "Manage Channels",
    description: "Allows members to create, edit, or delete channels and categories.",
    category: "Management",
  },
  {
    key: "MANAGE_ROLES",
    bit: PermissionFlags.MANAGE_ROLES,
    label: "Manage Roles",
    description: "Allows members to create, edit, and assign roles below their highest role.",
    category: "Management",
  },
  {
    key: "MANAGE_GUILD",
    bit: PermissionFlags.MANAGE_GUILD,
    label: "Manage Server",
    description: "Allows members to change the server name, description, and system channel.",
    category: "Management",
  },
  {
    key: "MANAGE_EVENTS",
    bit: PermissionFlags.MANAGE_EVENTS,
    label: "Manage Events",
    description: "Allows members to create, edit, and cancel scheduled server events.",
    category: "Management",
  },
  {
    key: "MANAGE_BOTS",
    bit: PermissionFlags.MANAGE_BOTS,
    label: "Manage Bots",
    description: "Allows members to install bots into this server.",
    category: "Management",
  },
  {
    key: "ADMINISTRATOR",
    bit: PermissionFlags.ADMINISTRATOR,
    label: "Administrator",
    description: "Grants all permissions and bypasses channel-specific overwrites.",
    category: "Management",
  },
  {
    key: "CONNECT",
    bit: PermissionFlags.CONNECT,
    label: "Connect",
    description: "Allows members to join voice channels.",
    category: "Voice",
  },
  {
    key: "SPEAK",
    bit: PermissionFlags.SPEAK,
    label: "Speak",
    description: "Allows members to transmit audio in voice channels.",
    category: "Voice",
  },
  {
    key: "MUTE_MEMBERS",
    bit: PermissionFlags.MUTE_MEMBERS,
    label: "Mute Members",
    description: "Allows members to mute other members in voice channels.",
    category: "Voice",
  },
  {
    key: "DEAFEN_MEMBERS",
    bit: PermissionFlags.DEAFEN_MEMBERS,
    label: "Deafen Members",
    description: "Allows members to deafen other members in voice channels.",
    category: "Voice",
  },
];

export interface PermissionOverwriteInput {
  targetType: "role" | "member";
  targetId: string;
  allow: string | bigint;
  deny: string | bigint;
}

export function parsePermissions(value: string | bigint | number | null | undefined): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(value);
  if (!value) return 0n;
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

export function serializePermissions(value: bigint): string {
  return value.toString();
}

export function hasPermission(mask: bigint | string, flag: bigint): boolean {
  const parsed = typeof mask === "bigint" ? mask : parsePermissions(mask);
  if ((parsed & PermissionFlags.ADMINISTRATOR) === PermissionFlags.ADMINISTRATOR) {
    return true;
  }
  return (parsed & flag) === flag;
}

export function computeBasePermissions(params: {
  isOwner: boolean;
  everyonePermissions: string | bigint;
  rolePermissions: Array<string | bigint>;
}): bigint {
  if (params.isOwner) {
    return ALL_PERMISSIONS;
  }

  let permissions = parsePermissions(params.everyonePermissions);
  for (const rolePerm of params.rolePermissions) {
    permissions |= parsePermissions(rolePerm);
  }

  if ((permissions & PermissionFlags.ADMINISTRATOR) === PermissionFlags.ADMINISTRATOR) {
    return ALL_PERMISSIONS;
  }

  return permissions;
}

export function computeChannelPermissions(params: {
  isOwner: boolean;
  everyoneRoleId: string;
  memberRoleIds: string[];
  memberId: string;
  basePermissions: bigint;
  overwrites: PermissionOverwriteInput[];
}): bigint {
  if (
    params.isOwner ||
    (params.basePermissions & PermissionFlags.ADMINISTRATOR) === PermissionFlags.ADMINISTRATOR
  ) {
    return ALL_PERMISSIONS;
  }

  let permissions = params.basePermissions;

  // 1. @everyone overwrite
  const everyoneOverwrite = params.overwrites.find(
    (ow) => ow.targetType === "role" && ow.targetId === params.everyoneRoleId,
  );
  if (everyoneOverwrite) {
    permissions &= ~parsePermissions(everyoneOverwrite.deny);
    permissions |= parsePermissions(everyoneOverwrite.allow);
  }

  // 2. Combined role overwrites (excluding @everyone)
  const roleIdSet = new Set(params.memberRoleIds.filter((id) => id !== params.everyoneRoleId));
  let roleAllow = 0n;
  let roleDeny = 0n;
  for (const ow of params.overwrites) {
    if (ow.targetType === "role" && roleIdSet.has(ow.targetId)) {
      roleAllow |= parsePermissions(ow.allow);
      roleDeny |= parsePermissions(ow.deny);
    }
  }
  permissions &= ~roleDeny;
  permissions |= roleAllow;

  // 3. Member-specific overwrite
  const memberOverwrite = params.overwrites.find(
    (ow) => ow.targetType === "member" && ow.targetId === params.memberId,
  );
  if (memberOverwrite) {
    permissions &= ~parsePermissions(memberOverwrite.deny);
    permissions |= parsePermissions(memberOverwrite.allow);
  }

  return permissions;
}

export function canManageTargetRole(
  actorHighestPos: number,
  targetPos: number,
  isOwner: boolean,
): boolean {
  if (isOwner) return true;
  return actorHighestPos > targetPos;
}

export function canModerateTargetMember(
  actorHighestPos: number,
  targetHighestPos: number,
  isOwner: boolean,
  targetIsOwner: boolean,
): boolean {
  if (targetIsOwner) return false;
  if (isOwner) return true;
  return actorHighestPos > targetHighestPos;
}
