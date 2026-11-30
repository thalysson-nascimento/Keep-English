import "server-only";
import { getPrismaClient } from "@/core/database/prisma";
import {
  BillingError,
  type BillingRepository,
} from "../application/billing-contracts";
import {
  entitledSubscriptionStates,
  hasPremiumAccess,
} from "../domain/subscription";

const subscriptionSelect = {
  userId: true,
  purchaseToken: true,
  accountId: true,
  productId: true,
  basePlanId: true,
  state: true,
  expiresAt: true,
  autoRenewing: true,
  acknowledged: true,
  lastVerifiedAt: true,
} as const;

export function createBillingRepository(): BillingRepository {
  const prisma = getPrismaClient();
  return {
    async ensureAccountId(userId, accountId) {
      await prisma.user.updateMany({
        where: { id: userId, googlePlayAccountId: null },
        data: { googlePlayAccountId: accountId },
      });
    },
    async findUserIdByAccountId(accountId) {
      const user = await prisma.user.findUnique({
        where: { googlePlayAccountId: accountId },
        select: { id: true },
      });
      return user?.id ?? null;
    },
    findByToken(purchaseToken) {
      return prisma.playSubscription.findUnique({
        where: { purchaseToken },
        select: subscriptionSelect,
      });
    },
    async findCurrent(userId, now) {
      const active = await prisma.playSubscription.findFirst({
        where: {
          userId,
          state: { in: entitledSubscriptionStates },
          expiresAt: { gt: now },
        },
        orderBy: { expiresAt: "desc" },
        select: subscriptionSelect,
      });
      return (
        active ??
        prisma.playSubscription.findFirst({
          where: { userId },
          orderBy: { lastVerifiedAt: "desc" },
          select: subscriptionSelect,
        })
      );
    },
    save(subscription, linkedPurchaseToken) {
      return prisma.$transaction(async (transaction) => {
        const existing = await transaction.playSubscription.upsert({
          where: { purchaseToken: subscription.purchaseToken },
          create: subscription,
          update: {},
          select: subscriptionSelect,
        });
        if (existing.userId !== subscription.userId)
          throw new BillingError("account_mismatch");
        const updated = await transaction.playSubscription.updateMany({
          where: {
            purchaseToken: subscription.purchaseToken,
            userId: subscription.userId,
            lastVerifiedAt: { lte: subscription.lastVerifiedAt },
          },
          data: {
            ...subscription,
            acknowledged: existing.acknowledged || subscription.acknowledged,
          },
        });
        if (
          updated.count &&
          linkedPurchaseToken &&
          linkedPurchaseToken !== subscription.purchaseToken &&
          hasPremiumAccess(subscription, subscription.lastVerifiedAt)
        ) {
          await transaction.playSubscription.updateMany({
            where: {
              purchaseToken: linkedPurchaseToken,
              lastVerifiedAt: { lte: subscription.lastVerifiedAt },
            },
            data: {
              state: "SUBSCRIPTION_STATE_EXPIRED",
              expiresAt: subscription.lastVerifiedAt,
              lastVerifiedAt: subscription.lastVerifiedAt,
            },
          });
        }
        return transaction.playSubscription.findUniqueOrThrow({
          where: { purchaseToken: subscription.purchaseToken },
          select: subscriptionSelect,
        });
      });
    },
    async markAcknowledged(purchaseToken) {
      await prisma.playSubscription.update({
        where: { purchaseToken },
        data: { acknowledged: true },
      });
    },
  };
}
