const dayInMs = 86_400_000;

export const referralLinkDays = 7;
export const referralPremiumDays = 7;
export const referralBannerIntervalDays = 7;
export const referralCookieName = "keep_referral";

export function isReferralCode(
  value: string | null | undefined,
): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{6,16}$/.test(value);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * dayInMs);
}

export function getLinkExpiresAt(createdAt: Date): Date {
  return addDays(createdAt, referralLinkDays);
}

export function isLinkActive(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() > now.getTime();
}

export function canAttachReferral(input: {
  referrerId: string;
  expiresAt: Date;
  newUserId: string;
  now: Date;
}): boolean {
  return (
    input.referrerId !== input.newUserId &&
    isLinkActive(input.expiresAt, input.now)
  );
}

export function isReferralPremiumActive(
  endsAt: Date | null,
  now: Date,
): boolean {
  return endsAt !== null && endsAt.getTime() > now.getTime();
}

// Each converted friend adds a period right after the current one, so days stack.
export function getNextPremiumPeriod(
  currentEndsAt: Date | null,
  now: Date,
): { startsAt: Date; endsAt: Date } {
  const startsAt =
    currentEndsAt && isReferralPremiumActive(currentEndsAt, now)
      ? currentEndsAt
      : now;
  return { startsAt, endsAt: addDays(startsAt, referralPremiumDays) };
}

export function shouldShowReferralBanner(input: {
  hasReferred: boolean;
  isPremium: boolean;
  lastSeenAt: number | null;
  now: number;
}): boolean {
  if (input.hasReferred || input.isPremium) return false;
  if (input.lastSeenAt === null) return true;
  return input.now - input.lastSeenAt >= referralBannerIntervalDays * dayInMs;
}
