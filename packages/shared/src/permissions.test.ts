import { describe, expect, it } from "vite-plus/test";
import {
  ALL_PERMISSIONS,
  canManageTargetRole,
  canModerateTargetMember,
  computeBasePermissions,
  computeChannelPermissions,
  DEFAULT_EVERYONE_PERMISSIONS,
  hasPermission,
  parsePermissions,
  PermissionFlags,
  serializePermissions,
} from "./permissions";

describe("permissions bitmask engine", () => {
  it("parses and serializes 64-bit bitmasks cleanly", () => {
    const raw = serializePermissions(DEFAULT_EVERYONE_PERMISSIONS);
    expect(parsePermissions(raw)).toBe(DEFAULT_EVERYONE_PERMISSIONS);
    expect(parsePermissions(null)).toBe(0n);
    expect(parsePermissions("not-a-number")).toBe(0n);
  });

  it("checks individual permission flags and ADMINISTRATOR short-circuit", () => {
    expect(hasPermission(DEFAULT_EVERYONE_PERMISSIONS, PermissionFlags.VIEW_CHANNEL)).toBe(true);
    expect(hasPermission(DEFAULT_EVERYONE_PERMISSIONS, PermissionFlags.MANAGE_GUILD)).toBe(false);
    expect(hasPermission(PermissionFlags.ADMINISTRATOR, PermissionFlags.BAN_MEMBERS)).toBe(true);
    expect(hasPermission(PermissionFlags.ADMINISTRATOR, PermissionFlags.MANAGE_ROLES)).toBe(true);
  });

  it("computes base permissions for owner, admin, and combined roles", () => {
    expect(
      computeBasePermissions({
        isOwner: true,
        everyonePermissions: "0",
        rolePermissions: [],
      }),
    ).toBe(ALL_PERMISSIONS);

    expect(
      computeBasePermissions({
        isOwner: false,
        everyonePermissions: serializePermissions(PermissionFlags.VIEW_CHANNEL),
        rolePermissions: [serializePermissions(PermissionFlags.ADMINISTRATOR)],
      }),
    ).toBe(ALL_PERMISSIONS);

    const combined = computeBasePermissions({
      isOwner: false,
      everyonePermissions: serializePermissions(PermissionFlags.VIEW_CHANNEL),
      rolePermissions: [
        serializePermissions(PermissionFlags.SEND_MESSAGES),
        serializePermissions(PermissionFlags.KICK_MEMBERS),
      ],
    });
    expect(hasPermission(combined, PermissionFlags.VIEW_CHANNEL)).toBe(true);
    expect(hasPermission(combined, PermissionFlags.SEND_MESSAGES)).toBe(true);
    expect(hasPermission(combined, PermissionFlags.KICK_MEMBERS)).toBe(true);
    expect(hasPermission(combined, PermissionFlags.BAN_MEMBERS)).toBe(false);
  });

  it("applies channel overwrites in exact Discord precedence order", () => {
    const everyoneId = "role-everyone";
    const modRoleId = "role-mod";
    const vipRoleId = "role-vip";
    const userId = "user-1";

    // @everyone denies VIEW_CHANNEL, Moderator allows VIEW_CHANNEL
    const modPerms = computeChannelPermissions({
      isOwner: false,
      everyoneRoleId: everyoneId,
      memberRoleIds: [everyoneId, modRoleId],
      memberId: userId,
      basePermissions: DEFAULT_EVERYONE_PERMISSIONS,
      overwrites: [
        {
          targetType: "role",
          targetId: everyoneId,
          allow: "0",
          deny: serializePermissions(PermissionFlags.VIEW_CHANNEL),
        },
        {
          targetType: "role",
          targetId: modRoleId,
          allow: serializePermissions(PermissionFlags.VIEW_CHANNEL),
          deny: "0",
        },
      ],
    });
    expect(hasPermission(modPerms, PermissionFlags.VIEW_CHANNEL)).toBe(true);

    // Normal user without modRole cannot view
    const normalPerms = computeChannelPermissions({
      isOwner: false,
      everyoneRoleId: everyoneId,
      memberRoleIds: [everyoneId, vipRoleId],
      memberId: userId,
      basePermissions: DEFAULT_EVERYONE_PERMISSIONS,
      overwrites: [
        {
          targetType: "role",
          targetId: everyoneId,
          allow: "0",
          deny: serializePermissions(PermissionFlags.VIEW_CHANNEL),
        },
        {
          targetType: "role",
          targetId: modRoleId,
          allow: serializePermissions(PermissionFlags.VIEW_CHANNEL),
          deny: "0",
        },
      ],
    });
    expect(hasPermission(normalPerms, PermissionFlags.VIEW_CHANNEL)).toBe(false);

    // Member overwrite beats role deny
    const memberOverridePerms = computeChannelPermissions({
      isOwner: false,
      everyoneRoleId: everyoneId,
      memberRoleIds: [everyoneId, vipRoleId],
      memberId: userId,
      basePermissions: DEFAULT_EVERYONE_PERMISSIONS,
      overwrites: [
        {
          targetType: "role",
          targetId: vipRoleId,
          allow: "0",
          deny: serializePermissions(PermissionFlags.SEND_MESSAGES),
        },
        {
          targetType: "member",
          targetId: userId,
          allow: serializePermissions(PermissionFlags.SEND_MESSAGES),
          deny: "0",
        },
      ],
    });
    expect(hasPermission(memberOverridePerms, PermissionFlags.SEND_MESSAGES)).toBe(true);
  });

  it("enforces role and moderation hierarchy", () => {
    expect(canManageTargetRole(20, 10, false)).toBe(true);
    expect(canManageTargetRole(20, 20, false)).toBe(false);
    expect(canManageTargetRole(10, 20, false)).toBe(false);
    expect(canManageTargetRole(0, 999, true)).toBe(true);

    expect(canModerateTargetMember(20, 10, false, false)).toBe(true);
    expect(canModerateTargetMember(20, 20, false, false)).toBe(false);
    expect(canModerateTargetMember(999, 0, true, true)).toBe(false);
    expect(canModerateTargetMember(0, 999, true, false)).toBe(true);
  });

  it("includes CONNECT and SPEAK in DEFAULT_EVERYONE_PERMISSIONS and supports voice overwrites", () => {
    expect(hasPermission(DEFAULT_EVERYONE_PERMISSIONS, PermissionFlags.CONNECT)).toBe(true);
    expect(hasPermission(DEFAULT_EVERYONE_PERMISSIONS, PermissionFlags.SPEAK)).toBe(true);
    expect(hasPermission(DEFAULT_EVERYONE_PERMISSIONS, PermissionFlags.MUTE_MEMBERS)).toBe(false);

    const everyoneId = "role-everyone";
    const perms = computeChannelPermissions({
      isOwner: false,
      everyoneRoleId: everyoneId,
      memberRoleIds: [everyoneId],
      memberId: "user-1",
      basePermissions: DEFAULT_EVERYONE_PERMISSIONS,
      overwrites: [
        {
          targetType: "role",
          targetId: everyoneId,
          allow: "0",
          deny: serializePermissions(PermissionFlags.SPEAK),
        },
      ],
    });
    expect(hasPermission(perms, PermissionFlags.CONNECT)).toBe(true);
    expect(hasPermission(perms, PermissionFlags.SPEAK)).toBe(false);
  });
});
