import type { CommandContext } from "@cord/bot-sdk";
import {
  canModerateTargetMember,
  computeBasePermissions,
  hasPermission,
} from "@cord/shared/permissions";
import type { GuildDto, MemberDto, RoleDto } from "@cord/shared/types";

type AuthSuccess<HasTarget extends boolean> = HasTarget extends true
  ? { ok: true; guild: GuildDto; roles: RoleDto[]; members: MemberDto[]; target: MemberDto }
  : { ok: true; guild: GuildDto; roles: RoleDto[]; members: MemberDto[] };

type AuthFailure = { ok: false; error: string };

function resolveMemberRoles(
  member: MemberDto | undefined,
  roleMap: Map<string, RoleDto>,
  everyoneRole: RoleDto | undefined,
) {
  const memberRoles = (member?.roleIds ?? [])
    .map((id) => roleMap.get(id))
    .filter((r): r is RoleDto => Boolean(r));
  const highestPosition = memberRoles.reduce(
    (max, r) => Math.max(max, r.position),
    everyoneRole?.position ?? 0,
  );
  return { memberRoles, highestPosition };
}

export async function authorizeModerationAction(
  ctx: CommandContext,
  requiredFlag: bigint,
  targetUsername: string,
): Promise<AuthSuccess<true> | AuthFailure>;
export async function authorizeModerationAction(
  ctx: CommandContext,
  requiredFlag: bigint,
): Promise<AuthSuccess<false> | AuthFailure>;
export async function authorizeModerationAction(
  ctx: CommandContext,
  requiredFlag: bigint,
  targetUsername?: string,
): Promise<AuthSuccess<true> | AuthSuccess<false> | AuthFailure> {
  const [{ guild, roles }, { members }] = await Promise.all([
    ctx.rest.getGuild(ctx.guildId),
    ctx.rest.listMembers(ctx.guildId),
  ]);

  const everyoneRole = roles.find((r) => r.isEveryone);
  const roleMap = new Map(roles.map((r) => [r.id, r]));

  const actorIsOwner = guild.ownerId === ctx.user.id;
  const actorMember = members.find((m) => m.userId === ctx.user.id);
  const actorInfo = resolveMemberRoles(actorMember, roleMap, everyoneRole);

  const actorPerms = computeBasePermissions({
    isOwner: actorIsOwner,
    everyonePermissions: everyoneRole?.permissions ?? "0",
    rolePermissions: actorInfo.memberRoles.map((r) => r.permissions),
  });

  if (!hasPermission(actorPerms, requiredFlag)) {
    return {
      ok: false,
      error: "🚫 You don't have permission to run this command.",
    };
  }

  if (targetUsername === undefined) {
    return { ok: true, guild, roles, members };
  }

  const handle = targetUsername.trim().replace(/^@/, "").toLowerCase();
  if (!handle) {
    return { ok: false, error: "⚠️ Please provide a valid username." };
  }

  const target = members.find((m) => m.user.username?.toLowerCase() === handle);
  if (!target) {
    return { ok: false, error: `⚠️ Could not find member \`@${handle}\` in this server.` };
  }
  if (target.user.isBot) {
    return { ok: false, error: "⚠️ Cannot moderate a bot user with this command." };
  }
  if (target.userId === ctx.user.id) {
    return { ok: false, error: "⚠️ You cannot run this command on yourself." };
  }

  const targetIsOwner = guild.ownerId === target.userId;
  const targetInfo = resolveMemberRoles(target, roleMap, everyoneRole);

  if (
    !canModerateTargetMember(
      actorInfo.highestPosition,
      targetInfo.highestPosition,
      actorIsOwner,
      targetIsOwner,
    )
  ) {
    return {
      ok: false,
      error: "🚫 You cannot moderate a member with an equal or higher role (or the server owner).",
    };
  }

  return { ok: true, guild, roles, members, target };
}
