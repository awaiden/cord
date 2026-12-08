import { and, asc, eq } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import { canManageTargetRole, PermissionFlags } from "@cord/shared/permissions";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import { db, roles } from "../../db";
import { gatewayHub } from "../../gateway/runtime";
import { permissionsService } from "../permissions/permissions.service";

export const rolesService = {
  async listForGuild(guildId: string, userId: string) {
    await permissionsService.getMemberContext(guildId, userId);
    return db.select().from(roles).where(eq(roles.guildId, guildId)).orderBy(asc(roles.position));
  },

  async create(
    guildId: string,
    userId: string,
    input: {
      name: string;
      color: string;
      permissions: string;
      hoist: boolean;
      mentionable: boolean;
    },
  ) {
    const ctx = await permissionsService.assertGuildPermission(
      guildId,
      userId,
      PermissionFlags.MANAGE_ROLES,
    );

    const maxPos = ctx.allGuildRoles.reduce((acc, r) => Math.max(acc, r.position), 0);
    const nextPos = ctx.isOwner
      ? maxPos + 1
      : Math.max(1, Math.min(maxPos + 1, ctx.highestPosition - 1));

    const [created] = await db
      .insert(roles)
      .values({
        id: generateId(),
        guildId,
        name: input.name,
        color: input.color,
        permissions: input.permissions,
        hoist: input.hoist,
        mentionable: input.mentionable,
        position: nextPos,
        isEveryone: false,
      })
      .returning();

    if (created) {
      await gatewayHub.dispatchToGuild(
        guildId,
        "ROLE_CREATE",
        { guildId, role: created },
        GatewayIntents.GUILDS,
      );
    }

    return created;
  },

  async update(
    guildId: string,
    roleId: string,
    userId: string,
    input: {
      name?: string;
      color?: string;
      permissions?: string;
      hoist?: boolean;
      mentionable?: boolean;
    },
  ) {
    const ctx = await permissionsService.assertGuildPermission(
      guildId,
      userId,
      PermissionFlags.MANAGE_ROLES,
    );

    const targetRole = ctx.allGuildRoles.find((r) => r.id === roleId);
    if (!targetRole) {
      throw new NotFoundError("Role not found");
    }

    if (
      !targetRole.isEveryone &&
      !canManageTargetRole(ctx.highestPosition, targetRole.position, ctx.isOwner)
    ) {
      throw new ForbiddenError("Cannot edit a role equal to or above your highest role");
    }

    const [updated] = await db
      .update(roles)
      .set(targetRole.isEveryone ? { permissions: input.permissions } : input)
      .where(and(eq(roles.id, roleId), eq(roles.guildId, guildId)))
      .returning();

    if (!updated) {
      throw new NotFoundError("Role not found");
    }

    await gatewayHub.dispatchToGuild(
      guildId,
      "ROLE_UPDATE",
      { guildId, role: updated },
      GatewayIntents.GUILDS,
    );

    return updated;
  },

  async reorder(guildId: string, userId: string, roleIds: string[]) {
    const ctx = await permissionsService.assertGuildPermission(
      guildId,
      userId,
      PermissionFlags.MANAGE_ROLES,
    );

    const nonEveryone = ctx.allGuildRoles.filter((r) => !r.isEveryone);
    const nonEveryoneMap = new Map(nonEveryone.map((r) => [r.id, r]));

    // Verify no actor attempts to reorder roles at or above their highest position
    for (const rid of roleIds) {
      const role = nonEveryoneMap.get(rid);
      if (!role) {
        throw new BadRequestError(`Invalid role in reorder list: ${rid}`);
      }
      if (!canManageTargetRole(ctx.highestPosition, role.position, ctx.isOwner)) {
        throw new ForbiddenError(`Cannot reorder role "${role.name}" above or equal to yours`);
      }
    }

    await db.transaction(async (tx) => {
      let pos = 1;
      for (const rid of roleIds) {
        await tx
          .update(roles)
          .set({ position: pos })
          .where(and(eq(roles.id, rid), eq(roles.guildId, guildId)));
        pos += 1;
      }
    });

    const updatedRoles = await db
      .select()
      .from(roles)
      .where(eq(roles.guildId, guildId))
      .orderBy(asc(roles.position));

    await gatewayHub.dispatchToGuild(
      guildId,
      "ROLE_UPDATE",
      { guildId, roles: updatedRoles },
      GatewayIntents.GUILDS,
    );

    return updatedRoles;
  },

  async remove(guildId: string, roleId: string, userId: string) {
    const ctx = await permissionsService.assertGuildPermission(
      guildId,
      userId,
      PermissionFlags.MANAGE_ROLES,
    );

    const targetRole = ctx.allGuildRoles.find((r) => r.id === roleId);
    if (!targetRole) {
      throw new NotFoundError("Role not found");
    }
    if (targetRole.isEveryone) {
      throw new BadRequestError("Cannot delete the @everyone role");
    }
    if (targetRole.managedBotId) {
      throw new BadRequestError("Cannot delete a bot-managed role; kick the bot instead");
    }
    if (!canManageTargetRole(ctx.highestPosition, targetRole.position, ctx.isOwner)) {
      throw new ForbiddenError("Cannot delete a role equal to or above your highest role");
    }

    await db.delete(roles).where(and(eq(roles.id, roleId), eq(roles.guildId, guildId)));

    await gatewayHub.dispatchToGuild(
      guildId,
      "ROLE_DELETE",
      { guildId, roleId },
      GatewayIntents.GUILDS,
    );
  },
};
