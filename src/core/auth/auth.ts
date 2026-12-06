import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { getPrismaClient } from "@/core/database/prisma";
import { avatarSchema, defaultAvatar } from "@/features/auth/domain/avatars";
import {
  isReferralCode,
  referralCookieName,
} from "@/features/referral/domain/referral";
import { attachReferral } from "@/features/referral/infrastructure/prisma-referral-repository";

function getRequiredEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(
      `${name} must be set before creating the authentication instance.`,
    );
  }

  return value;
}

function getAuthBaseURL(): string {
  const baseURL = getRequiredEnvironmentVariable("BETTER_AUTH_URL");
  let parsedURL: URL;

  try {
    parsedURL = new URL(baseURL);
  } catch {
    throw new Error("BETTER_AUTH_URL must be a valid HTTP or HTTPS URL.");
  }

  const isHttpProtocol =
    parsedURL.protocol === "http:" || parsedURL.protocol === "https:";

  if (!isHttpProtocol || parsedURL.username || parsedURL.password) {
    throw new Error("BETTER_AUTH_URL must be a valid HTTP or HTTPS URL.");
  }

  return baseURL;
}

// A broken invite must never block the sign-up itself.
async function attachInvite(userId: string, code: string | null | undefined) {
  if (!isReferralCode(code)) return;
  try {
    await attachReferral(code, userId, new Date());
  } catch (error) {
    console.error("Could not attach referral invite.", error);
  }
}

export function createAuth() {
  const secret = getRequiredEnvironmentVariable("BETTER_AUTH_SECRET");

  if (secret.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must be at least 32 characters long.");
  }

  const baseURL = getAuthBaseURL();
  const prisma = getPrismaClient();

  return betterAuth({
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    secret,
    baseURL,
    user: {
      deleteUser: {
        enabled: true,
      },
      additionalFields: {
        avatar: {
          type: "string",
          required: true,
          input: true,
          defaultValue: defaultAvatar,
          validator: { input: avatarSchema },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
    },
    databaseHooks: {
      user: {
        create: {
          async before(user) {
            if (!avatarSchema.safeParse(user.avatar).success) {
              return false;
            }
          },
          async after(user, context) {
            await attachInvite(user.id, context?.getCookie(referralCookieName));
            if (context) {
              context.setCookie(referralCookieName, "", {
                maxAge: 0,
                path: "/",
              });
            }
            await prisma.$transaction([
              prisma.word.updateMany({
                where: { userId: null },
                data: { userId: user.id },
              }),
              prisma.dailyGoal.updateMany({
                where: { userId: null },
                data: { userId: user.id },
              }),
              prisma.vocabularyTest.updateMany({
                where: { userId: null },
                data: { userId: user.id },
              }),
            ]);
          },
        },
      },
    },
  });
}
