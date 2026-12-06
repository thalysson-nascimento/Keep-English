import { z } from "zod";

export const purchaseTokenSchema = z.string().min(1).max(4096);
export const verifyPurchaseSchema = z
  .object({ purchaseToken: purchaseTokenSchema })
  .strict();
export const billingStatusSchema = z.object({
  available: z.boolean(),
  accountId: z.string().regex(/^[a-f0-9]{64}$/),
  productId: z.string(),
  basePlanId: z.string(),
  entitlements: z.object({
    adsDisabled: z.boolean(),
    unlimitedTests: z.boolean(),
    unlimitedBattles: z.boolean(),
  }),
  subscription: z
    .object({
      state: z.string(),
      expiresAt: z.string().datetime().nullable(),
      autoRenewing: z.boolean(),
    })
    .nullable(),
  referralPremiumEndsAt: z.string().datetime().nullable(),
});
export type BillingStatus = z.infer<typeof billingStatusSchema>;
