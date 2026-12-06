import "server-only";
import { randomBytes } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { getPrismaClient } from "@/core/database/prisma";
import type {
  ReferralLinkData,
  ReferralSummary,
} from "../application/referral-repository";
import {
  canAttachReferral,
  getLinkExpiresAt,
  getNextPremiumPeriod,
} from "../domain/referral";

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function createReferralCode(): string {
  return randomBytes(6).toString("base64url");
}

function findActiveLink(
  prisma: PrismaClient,
  userId: string,
  now: Date,
): Promise<ReferralLinkData | null> {
  return prisma.referralLink.findFirst({
    where: { referrerId: userId, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
    select: { code: true, expiresAt: true },
  });
}

function createLink(
  prisma: PrismaClient,
  userId: string,
  now: Date,
): Promise<ReferralLinkData> {
  return prisma.referralLink.create({
    data: {
      code: createReferralCode(),
      referrerId: userId,
      createdAt: now,
      expiresAt: getLinkExpiresAt(now),
    },
    select: { code: true, expiresAt: true },
  });
}

export async function getOrCreateReferralLink(
  userId: string,
  now: Date,
  prisma: PrismaClient = getPrismaClient(),
): Promise<ReferralLinkData> {
  const active = await findActiveLink(prisma, userId, now);
  if (active) return active;
  try {
    return await createLink(prisma, userId, now);
  } catch (error) {
    // A random code collision is very unlikely; one retry is enough.
    if (!isUniqueViolation(error)) throw error;
    return createLink(prisma, userId, now);
  }
}

export async function attachReferral(
  code: string,
  newUserId: string,
  now: Date,
  prisma: PrismaClient = getPrismaClient(),
): Promise<boolean> {
  const link = await prisma.referralLink.findUnique({
    where: { code },
    select: { id: true, referrerId: true, expiresAt: true },
  });
  if (!link) return false;
  if (!canAttachReferral({ ...link, newUserId, now })) return false;
  try {
    await prisma.referral.create({
      data: {
        linkId: link.id,
        referrerId: link.referrerId,
        referredUserId: newUserId,
      },
    });
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

export async function getReferralPremiumEndsAt(
  userId: string,
  prisma: PrismaClient | Prisma.TransactionClient = getPrismaClient(),
): Promise<Date | null> {
  const result = await prisma.referral.aggregate({
    where: { referrerId: userId },
    _max: { premiumEndsAt: true },
  });
  return result._max.premiumEndsAt;
}

// Runs inside the transaction that records a DailyGoalCompletion.
export async function convertReferral(
  transaction: Prisma.TransactionClient,
  userId: string,
  now: Date,
): Promise<void> {
  const completions = await transaction.dailyGoalCompletion.count({
    where: { userId },
  });
  if (completions !== 1) return;
  const referral = await transaction.referral.findFirst({
    where: { referredUserId: userId, convertedAt: null },
    select: { id: true, referrerId: true },
  });
  if (!referral) return;
  // Friends of the same referrer converting at once must chain, not overlap.
  const lockKey = `referral:${referral.referrerId}`;
  await transaction.$queryRaw`SELECT TRUE AS locked FROM pg_advisory_xact_lock(hashtext(${lockKey}))`;
  const currentEndsAt = await getReferralPremiumEndsAt(
    referral.referrerId,
    transaction,
  );
  const period = getNextPremiumPeriod(currentEndsAt, now);
  await transaction.referral.update({
    where: { id: referral.id },
    data: {
      convertedAt: now,
      premiumStartsAt: period.startsAt,
      premiumEndsAt: period.endsAt,
    },
  });
}

export async function getReferralSummary(
  userId: string,
  now: Date,
  prisma: PrismaClient = getPrismaClient(),
): Promise<ReferralSummary> {
  const [link, convertedCount, pendingCount, premiumEndsAt] = await Promise.all(
    [
      findActiveLink(prisma, userId, now),
      prisma.referral.count({
        where: { referrerId: userId, convertedAt: { not: null } },
      }),
      prisma.referral.count({
        where: { referrerId: userId, convertedAt: null },
      }),
      getReferralPremiumEndsAt(userId, prisma),
    ],
  );
  return {
    link,
    convertedCount,
    pendingCount,
    premiumEndsAt,
    hasReferred: convertedCount + pendingCount > 0,
  };
}
