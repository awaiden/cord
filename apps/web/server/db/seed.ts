import { and, eq } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import {
  ALL_PERMISSIONS,
  DEFAULT_EVERYONE_PERMISSIONS,
  PermissionFlags,
  serializePermissions,
} from "@cord/shared/permissions";
import { auth } from "../auth";
import { hashToken } from "../common/crypto";
import {
  botApplications,
  botCommands,
  channelPermissionOverwrites,
  channels,
  db,
  dmRecipients,
  friendships,
  guildEventRsvps,
  guildEvents,
  guildInvites,
  guildMembers,
  guilds,
  memberRoles,
  messageReactions,
  messages,
  roles,
  user as userTable,
} from "./index";

export const DEV_CORDBOT_TOKEN = "cord_dev_bot_token_for_local_testing";

async function ensureHumanUser(params: {
  email: string;
  name: string;
  username: string;
  password: string;
  role: "user" | "admin";
  bio: string;
  customStatus: string;
}) {
  const [existing] = await db
    .select()
    .from(userTable)
    .where(eq(userTable.email, params.email))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(userTable)
      .set({
        username: params.username,
        role: params.role,
        emailVerified: true,
        bio: params.bio,
        customStatus: params.customStatus,
      })
      .where(eq(userTable.id, existing.id))
      .returning();
    return updated!;
  }

  const res = await auth.api.signUpEmail({
    body: {
      email: params.email,
      name: params.name,
      password: params.password,
      username: params.username,
    },
  });

  const [updated] = await db
    .update(userTable)
    .set({
      username: params.username,
      role: params.role,
      emailVerified: true,
      bio: params.bio,
      customStatus: params.customStatus,
    })
    .where(eq(userTable.id, res.user.id))
    .returning();

  return updated!;
}

async function ensureCordBot(ownerId: string) {
  const [existingBot] = await db
    .select()
    .from(botApplications)
    .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
    .where(eq(userTable.username, "cordbot"))
    .limit(1);

  let botAppId: string;
  let botUserId: string;

  if (existingBot) {
    botAppId = existingBot.bot_applications.id;
    botUserId = existingBot.user.id;
    await db
      .update(botApplications)
      .set({
        tokenHash: hashToken(DEV_CORDBOT_TOKEN),
        tokenPrefix: DEV_CORDBOT_TOKEN.slice(0, 12),
        intents: GatewayIntents.ALL,
        publicBot: true,
      })
      .where(eq(botApplications.id, botAppId));
  } else {
    botUserId = generateId();
    botAppId = generateId();

    await db.insert(userTable).values({
      id: botUserId,
      name: "CordBot",
      username: "cordbot",
      email: "cordbot@bot.cord.local",
      emailVerified: true,
      role: "user",
      isBot: true,
      bio: "Official built-in Cord assistant bot with slash commands & welcome events.",
      status: "online",
      customStatus: "Type /ping or /help",
    });

    await db.insert(botApplications).values({
      id: botAppId,
      name: "CordBot",
      description: "Built-in utility & community bot (/ping, /roll, /poll, /serverinfo).",
      ownerId,
      botUserId,
      tokenHash: hashToken(DEV_CORDBOT_TOKEN),
      tokenPrefix: DEV_CORDBOT_TOKEN.slice(0, 12),
      intents: GatewayIntents.ALL,
      publicBot: true,
    });
  }

  const desiredCommands = [
    {
      name: "ping",
      description: "Check CordBot gateway status and latency",
      optionsSchema: [],
    },
    {
      name: "roll",
      description: "Roll a random dice number (default 6 sides)",
      optionsSchema: [
        { name: "sides", description: "Number of sides (2-1000)", required: false },
      ],
    },
    {
      name: "poll",
      description: "Create an instant reaction poll",
      optionsSchema: [
        { name: "question", description: "Poll question", required: true },
        { name: "options", description: "Comma-separated options (up to 5)", required: false },
      ],
    },
    {
      name: "serverinfo",
      description: "Show summary statistics for this server",
      optionsSchema: [],
    },
  ];

  const existingCmds = await db
    .select()
    .from(botCommands)
    .where(eq(botCommands.botApplicationId, botAppId));

  for (const cmd of desiredCommands) {
    if (!existingCmds.some((c) => c.name === cmd.name && c.guildId === null)) {
      await db.insert(botCommands).values({
        id: generateId(),
        botApplicationId: botAppId,
        guildId: null,
        name: cmd.name,
        description: cmd.description,
        optionsSchema: cmd.optionsSchema,
      });
    }
  }

  return { botAppId, botUserId };
}

async function seed() {
  console.log("[Seed] Seeding cord-mvp database...");

  const alice = await ensureHumanUser({
    email: "alice@cord.local",
    name: "Alice Mercer",
    username: "alice",
    password: "password123",
    role: "admin",
    bio: "Building communities & bots on Cord.",
    customStatus: "Shipping cord-mvp",
  });

  const bob = await ensureHumanUser({
    email: "bob@cord.local",
    name: "Bob Vance",
    username: "bob",
    password: "password123",
    role: "user",
    bio: "Full-stack TypeScript & Hono enjoyer.",
    customStatus: "In #dev-talk",
  });

  const charlie = await ensureHumanUser({
    email: "charlie@cord.local",
    name: "Charlie Chen",
    username: "charlie",
    password: "password123",
    role: "user",
    bio: "Design systems & real-time UI.",
    customStatus: "Testing invites",
  });

  const cordBot = await ensureCordBot(alice.id);

  // Check if Cord HQ guild already exists
  const [existingGuild] = await db
    .select()
    .from(guilds)
    .where(and(eq(guilds.name, "Cord HQ"), eq(guilds.ownerId, alice.id)))
    .limit(1);

  if (!existingGuild) {
    const guildId = generateId();
    const everyoneRoleId = generateId();
    const vipRoleId = generateId();
    const modRoleId = generateId();
    const adminRoleId = generateId();
    const botRoleId = generateId();

    const catInfoId = generateId();
    const catCommId = generateId();
    const catStaffId = generateId();

    const chAnnouncementsId = generateId();
    const chGeneralId = generateId();
    const chDevTalkId = generateId();
    const chModOnlyId = generateId();

    await db.insert(guilds).values({
      id: guildId,
      name: "Cord HQ",
      description: "Official Cord MVP community — test RBAC, bots, events, and real-time chat.",
      ownerId: alice.id,
      systemChannelId: chGeneralId,
    });

    await db.insert(guildMembers).values([
      { guildId, userId: alice.id },
      { guildId, userId: bob.id },
      { guildId, userId: cordBot.botUserId },
    ]);

    await db.insert(roles).values([
      {
        id: everyoneRoleId,
        guildId,
        name: "@everyone",
        color: "#99aab5",
        position: 0,
        permissions: serializePermissions(DEFAULT_EVERYONE_PERMISSIONS),
        hoist: false,
        mentionable: false,
        isEveryone: true,
      },
      {
        id: vipRoleId,
        guildId,
        name: "VIP",
        color: "#f59e0b",
        position: 10,
        permissions: serializePermissions(
          DEFAULT_EVERYONE_PERMISSIONS | PermissionFlags.MENTION_EVERYONE,
        ),
        hoist: true,
        mentionable: true,
        isEveryone: false,
      },
      {
        id: botRoleId,
        guildId,
        name: "CordBot",
        color: "#5865f2",
        position: 15,
        permissions: serializePermissions(ALL_PERMISSIONS),
        hoist: true,
        mentionable: true,
        isEveryone: false,
        managedBotId: cordBot.botAppId,
      },
      {
        id: modRoleId,
        guildId,
        name: "Moderator",
        color: "#6366f1",
        position: 20,
        permissions: serializePermissions(
          DEFAULT_EVERYONE_PERMISSIONS |
            PermissionFlags.MANAGE_MESSAGES |
            PermissionFlags.KICK_MEMBERS |
            PermissionFlags.BAN_MEMBERS |
            PermissionFlags.MANAGE_EVENTS,
        ),
        hoist: true,
        mentionable: true,
        isEveryone: false,
      },
      {
        id: adminRoleId,
        guildId,
        name: "Admin",
        color: "#ef4444",
        position: 30,
        permissions: serializePermissions(ALL_PERMISSIONS),
        hoist: true,
        mentionable: true,
        isEveryone: false,
      },
    ]);

    await db.insert(memberRoles).values([
      { guildId, userId: alice.id, roleId: adminRoleId },
      { guildId, userId: alice.id, roleId: modRoleId },
      { guildId, userId: bob.id, roleId: vipRoleId },
      { guildId, userId: cordBot.botUserId, roleId: botRoleId },
    ]);

    await db.insert(channels).values([
      {
        id: catInfoId,
        guildId,
        parentId: null,
        type: "category",
        name: "Information",
        position: 0,
      },
      {
        id: chAnnouncementsId,
        guildId,
        parentId: catInfoId,
        type: "announcement",
        name: "announcements",
        topic: "Release notes and server announcements (read-only for @everyone)",
        position: 1,
      },
      {
        id: catCommId,
        guildId,
        parentId: null,
        type: "category",
        name: "Community",
        position: 10,
      },
      {
        id: chGeneralId,
        guildId,
        parentId: catCommId,
        type: "text",
        name: "general",
        topic: "General chat, slash commands (/ping, /poll, /serverinfo), and welcomes",
        position: 11,
      },
      {
        id: chDevTalkId,
        guildId,
        parentId: catCommId,
        type: "text",
        name: "dev-talk",
        topic: "Bun, Hono RPC, Drizzle ORM, Vite+, and Bot Gateway API",
        position: 12,
      },
      {
        id: catStaffId,
        guildId,
        parentId: null,
        type: "category",
        name: "Staff",
        position: 20,
      },
      {
        id: chModOnlyId,
        guildId,
        parentId: catStaffId,
        type: "text",
        name: "mod-only",
        topic: "Private moderation channel (restricted via channel permission overwrites)",
        position: 21,
      },
    ]);

    // Channel permission overwrites
    await db.insert(channelPermissionOverwrites).values([
      // Announcements: @everyone cannot send messages
      {
        id: generateId(),
        channelId: chAnnouncementsId,
        targetType: "role",
        targetId: everyoneRoleId,
        allow: "0",
        deny: serializePermissions(PermissionFlags.SEND_MESSAGES),
      },
      // #mod-only: deny @everyone VIEW_CHANNEL, allow Moderator VIEW_CHANNEL
      {
        id: generateId(),
        channelId: chModOnlyId,
        targetType: "role",
        targetId: everyoneRoleId,
        allow: "0",
        deny: serializePermissions(PermissionFlags.VIEW_CHANNEL),
      },
      {
        id: generateId(),
        channelId: chModOnlyId,
        targetType: "role",
        targetId: modRoleId,
        allow: serializePermissions(PermissionFlags.VIEW_CHANNEL | PermissionFlags.SEND_MESSAGES),
        deny: "0",
      },
    ]);

    await db.insert(guildInvites).values({
      code: "cordhq",
      guildId,
      channelId: chGeneralId,
      creatorId: alice.id,
      maxUses: null,
      uses: 1,
    });

    const msg1Id = generateId();
    const msg2Id = generateId();
    const msg3Id = generateId();
    const annMsgId = generateId();
    const modMsgId = generateId();

    await db.insert(messages).values([
      {
        id: annMsgId,
        channelId: chAnnouncementsId,
        authorId: alice.id,
        content:
          "Welcome to **Cord HQ**! Check out our upcoming **Weekly Community Townhall** in the Events modal, or visit `/developers` to create your own WebSocket Bot.",
        pinned: true,
      },
      {
        id: msg1Id,
        channelId: chGeneralId,
        authorId: alice.id,
        content:
          "Hey everyone! Try typing `/` in the message box to test `CordBot` slash commands like `/ping`, `/poll`, or `/serverinfo`.",
        pinned: true,
      },
      {
        id: msg2Id,
        channelId: chGeneralId,
        authorId: bob.id,
        content:
          "Real-time Gateway + RBAC overwrites + `@tanstack/react-router` all running cleanly on **Bun + Hono**!",
        replyToId: msg1Id,
      },
      {
        id: msg3Id,
        channelId: chGeneralId,
        authorId: cordBot.botUserId,
        content: "🤖 **CordBot** is online and listening on the WebSocket Gateway.",
      },
      {
        id: modMsgId,
        channelId: chModOnlyId,
        authorId: alice.id,
        content:
          "Staff channel active. Only users with **Moderator** or **Admin** roles can view this channel due to the `@everyone` `VIEW_CHANNEL` deny overwrite.",
      },
    ]);

    await db
      .update(channels)
      .set({ lastMessageId: annMsgId })
      .where(eq(channels.id, chAnnouncementsId));
    await db.update(channels).set({ lastMessageId: msg3Id }).where(eq(channels.id, chGeneralId));
    await db.update(channels).set({ lastMessageId: modMsgId }).where(eq(channels.id, chModOnlyId));

    await db.insert(messageReactions).values([
      { messageId: msg1Id, userId: bob.id, emoji: "🔥" },
      { messageId: msg1Id, userId: alice.id, emoji: "🚀" },
      { messageId: msg2Id, userId: alice.id, emoji: "👍" },
    ]);

    const eventId = generateId();
    const startsAt = new Date(Date.now() + 2 * 24 * 3600 * 1000);
    const endsAt = new Date(startsAt.getTime() + 3600 * 1000);
    await db.insert(guildEvents).values({
      id: eventId,
      guildId,
      channelId: chGeneralId,
      creatorId: alice.id,
      name: "Weekly Community Townhall",
      description: "Live Q&A, roadmap review, and bot SDK showcase in #general.",
      location: "#general",
      startsAt,
      endsAt,
      status: "scheduled",
    });

    await db.insert(guildEventRsvps).values([
      { eventId, userId: alice.id },
      { eventId, userId: bob.id },
    ]);
  }

  // Friendships: alice <-> bob (accepted), charlie -> alice (pending)
  const [abFriend] = await db
    .select()
    .from(friendships)
    .where(and(eq(friendships.requesterId, alice.id), eq(friendships.addresseeId, bob.id)))
    .limit(1);
  if (!abFriend) {
    await db.insert(friendships).values({
      id: generateId(),
      requesterId: alice.id,
      addresseeId: bob.id,
      status: "accepted",
    });
  }

  const [caFriend] = await db
    .select()
    .from(friendships)
    .where(and(eq(friendships.requesterId, charlie.id), eq(friendships.addresseeId, alice.id)))
    .limit(1);
  if (!caFriend) {
    await db.insert(friendships).values({
      id: generateId(),
      requesterId: charlie.id,
      addresseeId: alice.id,
      status: "pending",
    });
  }

  // 1:1 DM between alice & bob
  const aliceDms = await db
    .select({ channelId: dmRecipients.channelId })
    .from(dmRecipients)
    .where(eq(dmRecipients.userId, alice.id));
  const bobShared =
    aliceDms.length > 0
      ? await db
          .select({ channelId: dmRecipients.channelId })
          .from(dmRecipients)
          .where(eq(dmRecipients.userId, bob.id))
      : [];
  const hasSharedDm = aliceDms.some((a) => bobShared.some((b) => b.channelId === a.channelId));

  if (!hasSharedDm) {
    const dmId = generateId();
    await db.insert(channels).values({
      id: dmId,
      guildId: null,
      type: "dm",
      name: "bob",
      position: 0,
    });
    await db.insert(dmRecipients).values([
      { channelId: dmId, userId: alice.id },
      { channelId: dmId, userId: bob.id },
    ]);
    const dmMsg1 = generateId();
    const dmMsg2 = generateId();
    await db.insert(messages).values([
      {
        id: dmMsg1,
        channelId: dmId,
        authorId: bob.id,
        content: "Hey Alice! Got the WebSocket Gateway running smoothly.",
      },
      {
        id: dmMsg2,
        channelId: dmId,
        authorId: alice.id,
        content: "Nice! Try joining with Charlie via invite code `cordhq` too.",
      },
    ]);
    await db.update(channels).set({ lastMessageId: dmMsg2 }).where(eq(channels.id, dmId));
  }

  console.log("[Seed] Complete!");
  console.log("  Demo Users (password: password123):");
  console.log("    - alice@cord.local (@alice, admin, owner of Cord HQ)");
  console.log("    - bob@cord.local   (@bob, member of Cord HQ, VIP role)");
  console.log("    - charlie@cord.local (@charlie, not yet in Cord HQ — test invite /invite/cordhq)");
  console.log(`  CordBot Token: ${DEV_CORDBOT_TOKEN}`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[Seed] Error:", err);
    process.exit(1);
  });
