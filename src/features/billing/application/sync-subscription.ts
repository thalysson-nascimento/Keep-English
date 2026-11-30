import { createHash } from "node:crypto";
import {
  BillingError,
  type BillingRepository,
  type GooglePlayGateway,
} from "./billing-contracts";
import {
  hasPremiumAccess,
  premiumBasePlanId,
  premiumProductId,
  type Subscription,
} from "../domain/subscription";

export function getGooglePlayAccountId(userId: string): string {
  return createHash("sha256").update(`keep-english/${userId}`).digest("hex");
}

export async function syncSubscription(
  input: { purchaseToken: string; userId?: string },
  repository: BillingRepository,
  gateway: GooglePlayGateway,
  checkedAt: Date = new Date(),
): Promise<Subscription | null> {
  const existing = await repository.findByToken(input.purchaseToken);
  if (input.userId && existing && existing.userId !== input.userId)
    throw new BillingError("account_mismatch");
  const purchase = await gateway.getPurchase(input.purchaseToken);
  if (
    purchase.productId !== premiumProductId ||
    purchase.basePlanId !== premiumBasePlanId
  )
    throw new BillingError("invalid_purchase");
  const accountId = purchase.accountId ?? existing?.accountId;
  if (!accountId) throw new BillingError("account_mismatch");
  const userId =
    input.userId ?? (await repository.findUserIdByAccountId(accountId));
  // Account deletion can race with a notification. Never recreate the account.
  if (!userId) return null;
  if (getGooglePlayAccountId(userId) !== accountId)
    throw new BillingError("account_mismatch");
  const stored = await repository.save(
    {
      userId,
      purchaseToken: input.purchaseToken,
      accountId,
      productId: purchase.productId,
      basePlanId: purchase.basePlanId,
      state: purchase.state,
      expiresAt: purchase.expiresAt,
      autoRenewing: purchase.autoRenewing,
      acknowledged: purchase.acknowledged,
      lastVerifiedAt: checkedAt,
    },
    purchase.linkedPurchaseToken,
  );
  // Persist Google's verified entitlement before acknowledgement. Failures return
  // 503 so both Play notifications and the app can retry without losing a purchase.
  if (!purchase.acknowledged && hasPremiumAccess(purchase, checkedAt)) {
    await gateway.acknowledge(input.purchaseToken);
    await repository.markAcknowledged(input.purchaseToken);
    stored.acknowledged = true;
  }
  return stored;
}
