import "server-only";
import { getUserEntitlements } from "@/features/billing/infrastructure/billing-service";
import type { ReferralLinkData } from "../application/referral-repository";
import type {
  ReferralLink,
  ReferralStatus,
} from "../application/referral-api.schema";
import { isReferralPremiumActive } from "../domain/referral";
import {
  getOrCreateReferralLink,
  getReferralSummary,
} from "./prisma-referral-repository";

function toPublicLink(link: ReferralLinkData): ReferralLink {
  const url = new URL("/registro", process.env.BETTER_AUTH_URL);
  url.searchParams.set("ref", link.code);
  return { url: url.toString(), expiresAt: link.expiresAt.toISOString() };
}

export async function getReferralStatus(
  userId: string,
): Promise<ReferralStatus> {
  const now = new Date();
  const [summary, entitlements] = await Promise.all([
    getReferralSummary(userId, now),
    getUserEntitlements(userId),
  ]);
  const premiumActive = isReferralPremiumActive(summary.premiumEndsAt, now);
  return {
    link: summary.link ? toPublicLink(summary.link) : null,
    convertedCount: summary.convertedCount,
    pendingCount: summary.pendingCount,
    premiumEndsAt:
      premiumActive && summary.premiumEndsAt
        ? summary.premiumEndsAt.toISOString()
        : null,
    hasReferred: summary.hasReferred,
    isPremium: entitlements.adsDisabled,
  };
}

export async function getShareableReferralLink(
  userId: string,
): Promise<ReferralLink> {
  return toPublicLink(await getOrCreateReferralLink(userId, new Date()));
}
