import type { Subscription } from "../domain/subscription";

export interface GooglePlayPurchase {
  accountId: string | null;
  productId: string;
  basePlanId: string;
  state: string;
  expiresAt: Date | null;
  autoRenewing: boolean;
  acknowledged: boolean;
  linkedPurchaseToken: string | null;
}

export interface GooglePlayGateway {
  getPurchase(purchaseToken: string): Promise<GooglePlayPurchase>;
  acknowledge(purchaseToken: string): Promise<void>;
}

export interface BillingRepository {
  ensureAccountId(userId: string, accountId: string): Promise<void>;
  findUserIdByAccountId(accountId: string): Promise<string | null>;
  findByToken(purchaseToken: string): Promise<Subscription | null>;
  findCurrent(userId: string, now: Date): Promise<Subscription | null>;
  save(
    subscription: Subscription,
    linkedPurchaseToken: string | null,
  ): Promise<Subscription>;
  markAcknowledged(purchaseToken: string): Promise<void>;
}

export class BillingError extends Error {
  constructor(
    readonly code:
      | "not_configured"
      | "provider_unavailable"
      | "invalid_purchase"
      | "account_mismatch",
    readonly providerStatus: number | null = null,
  ) {
    super(code);
    this.name = "BillingError";
  }
}
