import { and, desc, eq, ilike, ne, or } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { BadRequestError, NotFoundError } from "../../common/errors";
import { db, user } from "../../db";
import { gatewayHub } from "../../gateway/runtime";
import type { UserRoleInput } from "./users.schema";

const userPublicColumns = {
  id: user.id,
  name: user.name,
  username: user.username,
  email: user.email,
  emailVerified: user.emailVerified,
  image: user.image,
  role: user.role,
  isBot: user.isBot,
  bio: user.bio,
  status: user.status,
  customStatus: user.customStatus,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
};

const userDirectoryColumns = {
  id: user.id,
  name: user.name,
  username: user.username,
  image: user.image,
  isBot: user.isBot,
  bio: user.bio,
  status: user.status,
  customStatus: user.customStatus,
};

export const usersService = {
  async listUsers() {
    return db.select(userPublicColumns).from(user).orderBy(desc(user.createdAt));
  },

  async updateRole(id: string, role: UserRoleInput) {
    const [updated] = await db
      .update(user)
      .set({ role })
      .where(eq(user.id, id))
      .returning(userPublicColumns);

    if (!updated) {
      throw new NotFoundError("User not found");
    }

    return updated;
  },

  async getMe(userId: string) {
    const [row] = await db
      .select(userPublicColumns)
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!row) {
      throw new NotFoundError("User not found");
    }
    return row;
  },

  async updateMe(
    userId: string,
    input: {
      name?: string;
      username?: string;
      bio?: string | null;
      status?: "online" | "idle" | "dnd" | "offline";
      customStatus?: string | null;
    },
  ) {
    if (input.username) {
      const [taken] = await db
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.username, input.username), ne(user.id, userId)))
        .limit(1);
      if (taken) {
        throw new BadRequestError("Username is already taken");
      }
    }

    const [updated] = await db
      .update(user)
      .set(input)
      .where(eq(user.id, userId))
      .returning(userPublicColumns);

    if (!updated) {
      throw new NotFoundError("User not found");
    }

    if (input.status !== undefined || input.customStatus !== undefined) {
      gatewayHub.dispatchToUsers(
        [userId],
        "PRESENCE_UPDATE",
        {
          userId: updated.id,
          status: updated.status,
          customStatus: updated.customStatus,
          user: {
            id: updated.id,
            username: updated.username,
            name: updated.name,
            isBot: updated.isBot,
          },
        },
        GatewayIntents.PRESENCES,
      );
    }

    return updated;
  },

  async searchUsers(query: string, excludeUserId: string) {
    const pattern = `%${query.replace(/^@/, "")}%`;
    return db
      .select(userDirectoryColumns)
      .from(user)
      .where(
        and(
          ne(user.id, excludeUserId),
          eq(user.isBot, false),
          or(ilike(user.username, pattern), ilike(user.name, pattern)),
        ),
      )
      .limit(20);
  },
};
