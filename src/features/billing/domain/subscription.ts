export const premiumProductId = "keep_english_premium";
export const premiumBasePlanId = "monthly";
export const androidPackageName = "com.keepenglish.app";
export const subscriptionManagementUrl = `https://play.google.com/store/account/subscriptions?sku=${premiumProductId}&package=${androidPackageName}`;

export interface Subscription {
  userId: string;
  purchaseToken: string;
  accountId: string;
  productId: string;
  basePlanId: string;
  state: string;
  expiresAt: Date | null;
  autoRenewing: boolean;
  acknowledged: boolean;
  lastVerifiedAt: Date;
}

export interface PremiumEntitlements {
  adsDisabled: boolean;
  unlimitedTests: boolean;
  unlimitedBattles: boolean;
  unlimitedWords: boolean;
}

export const entitledSubscriptionStates = [
  "SUBSCRIPTION_STATE_ACTIVE",
  "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
  "SUBSCRIPTION_STATE_CANCELED",
];

export function requiresSubscriptionManagement(
  state: string | undefined,
): boolean {
  return [
    "SUBSCRIPTION_STATE_PENDING",
    "SUBSCRIPTION_STATE_ON_HOLD",
    "SUBSCRIPTION_STATE_PAUSED",
  ].includes(state ?? "");
}

export function hasPremiumAccess(
  subscription: Pick<Subscription, "state" | "expiresAt"> | null,
  now: Date = new Date(),
): boolean {
  if (!subscription?.expiresAt) return false;
  return (
    entitledSubscriptionStates.includes(subscription.state) &&
    subscription.expiresAt > now
  );
}

export function getPremiumEntitlements(
  isPremium: boolean,
): PremiumEntitlements {
  return {
    adsDisabled: isPremium,
    unlimitedTests: isPremium,
    unlimitedBattles: isPremium,
    unlimitedWords: isPremium,
  };
}
