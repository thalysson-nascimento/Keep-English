export interface ReferralLinkData {
  code: string;
  expiresAt: Date;
}

export interface ReferralSummary {
  link: ReferralLinkData | null;
  convertedCount: number;
  pendingCount: number;
  premiumEndsAt: Date | null;
  hasReferred: boolean;
}
