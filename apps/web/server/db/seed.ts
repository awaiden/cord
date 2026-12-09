import { and, eq } from "drizzle-orm";
import { GatewayIntents } from "@cord/shared/gateway";
import { generateId } from "@cord/shared/id";
import {
  ALL_PERMISSIONS,
  DEFAULT_EVERYONE_PERMISSIONS,
  parsePermissions,
  PermissionFlags,
  serializePermissions,
} from "@cord/shared/permissions";
import { auth } from "../auth";
import { hashToken } from "../common/crypto";
import {
  botApplications,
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
export const DEV_MODBOT_TOKEN = "cord_dev_modbot_token_for_local_testing";
export const DEV_EVENTBOT_TOKEN = "cord_dev_eventbot_token_for_local_testing";
export const DEV_FUNBOT_TOKEN = "cord_dev_funbot_token_for_local_testing";
export const DEV_MUSICBOT_TOKEN = "cord_dev_musicbot_token_for_local_testing";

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

interface SeedBotSpec {
  name: string;
  username: string;
  email: string;
  image: string;
  bio: string;
  customStatus: string;
  description: string;
  token: string;
  intents: number;
  oauthClientSecret?: string;
  redirectUris?: string[];
  dashboardUrl?: string | null;
}

async function ensureSeedBot(ownerId: string, spec: SeedBotSpec) {
  const tokenHash = hashToken(spec.token);
  const [existingByToken] = await db
    .select()
    .from(botApplications)
    .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
    .where(eq(botApplications.tokenHash, tokenHash))
    .limit(1);

  const [existingByUsername] = !existingByToken
    ? await db
        .select()
        .from(botApplications)
        .innerJoin(userTable, eq(botApplications.botUserId, userTable.id))
        .where(eq(userTable.username, spec.username))
        .limit(1)
    : [undefined];

  const existingBot = existingByToken ?? existingByUsername;

  let botAppId: string;
  let botUserId: string;

  if (existingBot) {
    botAppId = existingBot.bot_applications.id;
    botUserId = existingBot.user.id;
    await db
      .update(userTable)
      .set({
        name: spec.name,
        username: spec.username,
        image: spec.image,
        bio: spec.bio,
        customStatus: spec.customStatus,
      })
      .where(eq(userTable.id, botUserId));

    const oauthPatch = spec.oauthClientSecret
      ? {
          oauthClientSecretHash: hashToken(spec.oauthClientSecret),
          oauthClientSecretPrefix: spec.oauthClientSecret.slice(0, 12),
        }
      : {};

    await db
      .update(botApplications)
      .set({
        name: spec.name,
        description: spec.description,
        tokenHash,
        tokenPrefix: spec.token.slice(0, 12),
        intents: spec.intents,
        publicBot: true,
        ...(spec.redirectUris ? { redirectUris: spec.redirectUris } : {}),
        ...(spec.dashboardUrl !== undefined ? { dashboardUrl: spec.dashboardUrl } : {}),
        ...oauthPatch,
      })
      .where(eq(botApplications.id, botAppId));
  } else {
    botUserId = generateId();
    botAppId = generateId();

    await db.insert(userTable).values({
      id: botUserId,
      name: spec.name,
      username: spec.username,
      email: spec.email,
      image: spec.image,
      emailVerified: true,
      role: "user",
      isBot: true,
      bio: spec.bio,
      status: "online",
      customStatus: spec.customStatus,
    });

    await db.insert(botApplications).values({
      id: botAppId,
      name: spec.name,
      description: spec.description,
      ownerId,
      botUserId,
      tokenHash,
      tokenPrefix: spec.token.slice(0, 12),
      intents: spec.intents,
      publicBot: true,
      redirectUris: spec.redirectUris ?? [],
      dashboardUrl: spec.dashboardUrl ?? null,
      ...(spec.oauthClientSecret
        ? {
            oauthClientSecretHash: hashToken(spec.oauthClientSecret),
            oauthClientSecretPrefix: spec.oauthClientSecret.slice(0, 12),
          }
        : {}),
    });
  }

  return { botAppId, botUserId };
}

async function ensureBotInGuild(
  guildId: string,
  bot: { botAppId: string; botUserId: string },
  roleName: string,
  roleColor: string,
  position: number,
) {
  const [existingMember] = await db
    .select()
    .from(guildMembers)
    .where(and(eq(guildMembers.guildId, guildId), eq(guildMembers.userId, bot.botUserId)))
    .limit(1);

  if (!existingMember) {
    await db.insert(guildMembers).values({ guildId, userId: bot.botUserId });
  }

  const [existingRole] = await db
    .select()
    .from(roles)
    .where(and(eq(roles.guildId, guildId), eq(roles.managedBotId, bot.botAppId)))
    .limit(1);

  const roleId = existingRole?.id ?? generateId();
  if (!existingRole) {
    await db.insert(roles).values({
      id: roleId,
      guildId,
      name: roleName,
      color: roleColor,
      position,
      permissions: serializePermissions(ALL_PERMISSIONS),
      hoist: true,
      mentionable: true,
      isEveryone: false,
      managedBotId: bot.botAppId,
    });
  } else if (existingRole.name !== roleName || existingRole.color !== roleColor) {
    await db
      .update(roles)
      .set({ name: roleName, color: roleColor })
      .where(eq(roles.id, existingRole.id));
  }

  const [existingMemberRole] = await db
    .select()
    .from(memberRoles)
    .where(
      and(
        eq(memberRoles.guildId, guildId),
        eq(memberRoles.userId, bot.botUserId),
        eq(memberRoles.roleId, roleId),
      ),
    )
    .limit(1);

  if (!existingMemberRole) {
    await db.insert(memberRoles).values({ guildId, userId: bot.botUserId, roleId });
  }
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

  const miloRedirectUris = Array.from(
    new Set(
      [
        "http://localhost:5173/milo/callback",
        "http://127.0.0.1:3000/milo/callback",
        "http://127.0.0.1:3002/milo/callback",
        "https://cord.awaiden.com/milo/callback",
        process.env.BETTER_AUTH_URL
          ? `${process.env.BETTER_AUTH_URL.replace(/\/+$/, "")}/milo/callback`
          : null,
      ].filter((uri): uri is string => Boolean(uri)),
    ),
  );

  const cordBot = await ensureSeedBot(alice.id, {
    name: "Milo",
    username: "milo",
    email: "cordbot@bot.cord.local",
    image: "/avatars/milo.jpg",
    bio: "Official built-in Cord assistant bot with slash commands & welcome events.",
    customStatus: "Type /ping or /help",
    description: "Built-in utility & community bot (/ping, /roll, /poll, /serverinfo).",
    token: DEV_CORDBOT_TOKEN,
    intents: GatewayIntents.ALL,
    oauthClientSecret:
      process.env.MILO_OAUTH_CLIENT_SECRET || "cord_dev_milo_oauth_secret_for_local_testing",
    redirectUris: miloRedirectUris,
    dashboardUrl: "/milo",
  });

  const modBot = await ensureSeedBot(alice.id, {
    name: "Aegis",
    username: "aegis",
    email: "modbot@bot.cord.local",
    image: "/avatars/aegis.jpg",
    bio: "Server moderation & automod bot (/purge, /kick, /ban, /pin, /modinfo).",
    customStatus: "Guarding the server · /modhelp",
    description: "Moderation & safety bot with automod filtering.",
    token: DEV_MODBOT_TOKEN,
    intents:
      GatewayIntents.GUILDS |
      GatewayIntents.GUILD_MEMBERS |
      GatewayIntents.GUILD_MESSAGES |
      GatewayIntents.GUILD_MESSAGE_REACTIONS,
  });

  const eventBot = await ensureSeedBot(alice.id, {
    name: "Chrono",
    username: "chrono",
    email: "eventbot@bot.cord.local",
    image: "/avatars/chrono.jpg",
    bio: "Community events, countdowns, and reminders bot (/events, /schedule, /countdown, /remind).",
    customStatus: "Tracking events · /events",
    description: "Scheduled events & reminders bot.",
    token: DEV_EVENTBOT_TOKEN,
    intents:
      GatewayIntents.GUILDS | GatewayIntents.GUILD_MESSAGES | GatewayIntents.GUILD_SCHEDULED_EVENTS,
  });

  const funBot = await ensureSeedBot(alice.id, {
    name: "Jinx",
    username: "jinx",
    email: "funbot@bot.cord.local",
    image: "/avatars/jinx.jpg",
    bio: "Games, trivia, and social commands bot (/8ball, /coinflip, /choose, /trivia).",
    customStatus: "Play /trivia or /8ball",
    description: "Games, trivia & social bot.",
    token: DEV_FUNBOT_TOKEN,
    intents:
      GatewayIntents.GUILDS | GatewayIntents.GUILD_MESSAGES | GatewayIntents.GUILD_MESSAGE_REACTIONS,
  });

  const musicBot = await ensureSeedBot(alice.id, {
    name: "Lyra",
    username: "lyra",
    email: "musicbot@bot.cord.local",
    image: "/avatars/lyra.jpg",
    bio: "Voice channel music & radio bot (/play, /pause, /skip, /queue, /stations).",
    customStatus: "Listening · /play lofi",
    description: "Discord-style music & radio bot for voice channels.",
    token: DEV_MUSICBOT_TOKEN,
    intents:
      GatewayIntents.GUILDS | GatewayIntents.GUILD_MESSAGES | GatewayIntents.GUILD_VOICE_STATES,
  });

  // Check if Cord HQ guild already exists
  const [existingGuild] = await db
    .select()
    .from(guilds)
    .where(and(eq(guilds.name, "Cord HQ"), eq(guilds.ownerId, alice.id)))
    .limit(1);

  const cordHqGuildId = existingGuild?.id ?? generateId();
  if (!existingGuild) {
    const guildId = cordHqGuildId;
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

  await ensureBotInGuild(cordHqGuildId, cordBot, "Milo", "#5865f2", 15);
  await ensureBotInGuild(cordHqGuildId, modBot, "Aegis", "#ef4444", 16);
  await ensureBotInGuild(cordHqGuildId, eventBot, "Chrono", "#10b981", 17);
  await ensureBotInGuild(cordHqGuildId, funBot, "Jinx", "#f59e0b", 18);
  await ensureBotInGuild(cordHqGuildId, musicBot, "Lyra", "#ec4899", 19);

  // Ensure Cord HQ @everyone role has CONNECT | SPEAK permissions
  const [everyoneRole] = await db
    .select()
    .from(roles)
    .where(and(eq(roles.guildId, cordHqGuildId), eq(roles.isEveryone, true)))
    .limit(1);
  if (everyoneRole) {
    const currentPerms = parsePermissions(everyoneRole.permissions);
    const updatedPerms = currentPerms | PermissionFlags.CONNECT | PermissionFlags.SPEAK;
    if (updatedPerms !== currentPerms) {
      await db
        .update(roles)
        .set({ permissions: serializePermissions(updatedPerms) })
        .where(eq(roles.id, everyoneRole.id));
    }
  }

  // Ensure Cord HQ has a Voice Channels category with Lounge & Dev Sync voice channels
  const existingVoiceChannels = await db
    .select()
    .from(channels)
    .where(and(eq(channels.guildId, cordHqGuildId), eq(channels.type, "voice")));
  if (existingVoiceChannels.length === 0) {
    const voiceCatId = generateId();
    await db.insert(channels).values([
      {
        id: voiceCatId,
        guildId: cordHqGuildId,
        parentId: null,
        type: "category",
        name: "Voice Channels",
        position: 30,
      },
      {
        id: generateId(),
        guildId: cordHqGuildId,
        parentId: voiceCatId,
        type: "voice",
        name: "Lounge",
        topic: "Chill hangout & MusicBot",
        position: 31,
      },
      {
        id: generateId(),
        guildId: cordHqGuildId,
        parentId: voiceCatId,
        type: "voice",
        name: "Dev Sync",
        topic: "Pair programming & standups",
        position: 32,
      },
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
  console.log(`  CordBot Token:  ${DEV_CORDBOT_TOKEN}`);
  console.log(`  ModBot Token:   ${DEV_MODBOT_TOKEN}`);
  console.log(`  EventBot Token: ${DEV_EVENTBOT_TOKEN}`);
  console.log(`  FunBot Token:   ${DEV_FUNBOT_TOKEN}`);
  console.log(`  MusicBot Token: ${DEV_MUSICBOT_TOKEN}`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[Seed] Error:", err);
    process.exit(1);
  });
