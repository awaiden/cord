import {
  sendResetPasswordEmail,
  sendTwoFactorOtpEmail,
  sendVerificationEmail as sendVerificationEmailTemplate,
} from "@cord/emails";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { user as userTable } from "./db/auth-schema";

const requireEmailVerification = process.env.REQUIRE_EMAIL_VERIFICATION !== "false";

const devTrustedOrigins =
  process.env.NODE_ENV !== "production" ? ["http://localhost:*", "http://127.0.0.1:*"] : [];

const configuredOrigins = [
  process.env.BETTER_AUTH_URL,
  ...(process.env.TRUSTED_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean) ?? []),
].filter((origin): origin is string => Boolean(origin));

function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : `user_${cleaned || "cord"}`;
}

async function ensureUniqueUsername(candidate: string): Promise<string> {
  const base = sanitizeUsername(candidate);
  const existing = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.username, base))
    .limit(1);

  if (existing.length === 0) {
    return base;
  }

  for (let i = 0; i < 8; i++) {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const next = `${base.slice(0, 27)}_${suffix}`;
    const taken = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(userTable.username, next))
      .limit(1);
    if (taken.length === 0) {
      return next;
    }
  }

  return `${base.slice(0, 20)}_${Date.now().toString(36)}`;
}

export const auth = betterAuth({
  appName: "Cord",
  database: drizzleAdapter(db, {
    provider: "pg",
  }),
  plugins: [
    twoFactor({
      issuer: "Cord",
      otpOptions: {
        async sendOTP({ user, otp }) {
          if (process.env.NODE_ENV !== "production") {
            console.log(`[Auth] 2FA OTP for ${user.email}: ${otp}`);
          }
          await sendTwoFactorOtpEmail({
            to: user.email,
            name: user.name,
            otp,
          });
        },
      },
    }),
  ],
  trustedOrigins: [...devTrustedOrigins, ...configuredOrigins],
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for", "x-real-ip"],
    },
  },
  user: {
    additionalFields: {
      role: {
        type: ["user", "admin"] as ("user" | "admin")[],
        required: true,
        defaultValue: "user",
        input: false,
      },
      username: {
        type: "string",
        required: false,
        input: true,
      },
      isBot: {
        type: "boolean",
        required: true,
        defaultValue: false,
        input: false,
      },
      bio: {
        type: "string",
        required: false,
        input: true,
      },
      status: {
        type: ["online", "idle", "dnd", "offline"] as ("online" | "idle" | "dnd" | "offline")[],
        required: true,
        defaultValue: "online",
        input: false,
      },
      customStatus: {
        type: "string",
        required: false,
        input: true,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (userData) => {
          const raw =
            (userData as { username?: string | null }).username ||
            userData.name ||
            userData.email.split("@")[0] ||
            "user";
          const username = await ensureUniqueUsername(raw);
          return {
            data: {
              ...userData,
              username,
            },
          };
        },
      },
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": {
        window: 60,
        max: 10,
      },
      "/sign-up/email": {
        window: 60,
        max: 10,
      },
    },
  },
  socialProviders:
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          },
        }
      : undefined,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification,
    async sendResetPassword({ user, url }) {
      if (process.env.NODE_ENV !== "production") {
        console.log(`[Auth] Reset password link for ${user.email}: ${url}`);
      }
      await sendResetPasswordEmail({
        to: user.email,
        name: user.name,
        url,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: requireEmailVerification,
    sendOnSignIn: requireEmailVerification,
    autoSignInAfterVerification: true,
    async sendVerificationEmail({ user, url }) {
      if (process.env.NODE_ENV !== "production") {
        console.log(`[Auth] Verification link for ${user.email}: ${url}`);
      }
      await sendVerificationEmailTemplate({
        to: user.email,
        name: user.name,
        url,
      });
    },
  },
});
