import "server-only";
import {
  getGooglePlayAccountId,
  syncSubscription,
} from "../application/sync-subscription";
import {
  BillingError,
  type BillingRepository,
} from "../application/billing-contracts";
import {
  getPremiumEntitlements,
  hasPremiumAccess,
  premiumBasePlanId,
  premiumProductId,
} from "../domain/subscription";
import { isReferralPremiumActive } from "@/features/referral/domain/referral";
import { getReferralPremiumEndsAt } from "@/features/referral/infrastructure/prisma-referral-repository";
import { createBillingRepository } from "./prisma-billing-repository";
import {
  createGooglePlayGateway,
  isPlayBillingConfigured,
} from "./google-play";
import type { BillingStatus } from "../application/billing-api.schema";

export async function getUserEntitlements(userId: string) {
  const now = new Date();
  const [subscription, referralPremiumEndsAt] = await Promise.all([
    readVerifiedSubscription(userId, createBillingRepository(), now),
    getReferralPremiumEndsAt(userId),
  ]);
  return getPremiumEntitlements(
    hasPremiumAccess(subscription, now) ||
      isReferralPremiumActive(referralPremiumEndsAt, now),
  );
}

async function readVerifiedSubscription(
  userId: string,
  repository: BillingRepository,
  now: Date,
) {
  const subscription = await repository.findCurrent(userId, now);
  // Recheck on the server even if a modified client never opens the profile.
  // Tokens older than 60 days after expiry can no longer be queried at Google.
  if (
    subscription &&
    subscription.lastVerifiedAt.getTime() < now.getTime() - 15 * 60_000 &&
    subscription.expiresAt &&
    subscription.expiresAt.getTime() > now.getTime() - 60 * 24 * 60 * 60_000 &&
    (isPlayBillingConfigured() || hasPremiumAccess(subscription, now))
  ) {
    return syncSubscription(
      { userId, purchaseToken: subscription.purchaseToken },
      repository,
      createGooglePlayGateway(),
      now,
    );
  }
  return subscription;
}

export async function getBillingStatus(userId: string): Promise<BillingStatus> {
  const repository = createBillingRepository();
  const accountId = getGooglePlayAccountId(userId);
  await repository.ensureAccountId(userId, accountId);
  const now = new Date();
  const [subscription, referralPremiumEndsAt] = await Promise.all([
    readVerifiedSubscription(userId, repository, now),
    getReferralPremiumEndsAt(userId),
  ]);
  const referralPremium = isReferralPremiumActive(referralPremiumEndsAt, now);
  return {
    available: isPlayBillingConfigured(),
    accountId,
    productId: premiumProductId,
    basePlanId: premiumBasePlanId,
    entitlements: getPremiumEntitlements(
      hasPremiumAccess(subscription, now) || referralPremium,
    ),
    referralPremiumEndsAt:
      referralPremium && referralPremiumEndsAt
        ? referralPremiumEndsAt.toISOString()
        : null,
    subscription: subscription
      ? {
          state: subscription.state,
          expiresAt: subscription.expiresAt?.toISOString() ?? null,
          autoRenewing: subscription.autoRenewing,
        }
      : null,
  };
}

export function billingFailure(error: unknown): Response {
  const code = error instanceof BillingError ? error.code : "unexpected_error";
  console.error("Google Play billing operation failed.", {
    code,
    providerStatus: error instanceof BillingError ? error.providerStatus : null,
    errorType: error instanceof Error ? error.name : "unknown",
  });
  const status =
    code === "account_mismatch" ? 403 : code === "invalid_purchase" ? 422 : 503;
  return Response.json({ error: "billing_unavailable" }, { status });
}
