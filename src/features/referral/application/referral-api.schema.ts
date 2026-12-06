import { z } from "zod";

export const referralLinkSchema = z.object({
  url: z.string().url(),
  expiresAt: z.string().datetime(),
});

export const referralStatusSchema = z.object({
  link: referralLinkSchema.nullable(),
  convertedCount: z.number().int().nonnegative(),
  pendingCount: z.number().int().nonnegative(),
  premiumEndsAt: z.string().datetime().nullable(),
  hasReferred: z.boolean(),
  isPremium: z.boolean(),
});

export type ReferralLink = z.infer<typeof referralLinkSchema>;
export type ReferralStatus = z.infer<typeof referralStatusSchema>;
