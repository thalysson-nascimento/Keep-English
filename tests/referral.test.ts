import assert from "node:assert/strict";
import test from "node:test";
import {
  canAttachReferral,
  getLinkExpiresAt,
  getNextPremiumPeriod,
  isLinkActive,
  isReferralCode,
  isReferralPremiumActive,
  shouldShowReferralBanner,
} from "../src/features/referral/domain/referral";

const day = 86_400_000;
const now = new Date("2026-12-06T12:00:00Z");

test("link expires 7 days after creation", () => {
  assert.equal(getLinkExpiresAt(now).getTime(), now.getTime() + 7 * day);
  assert.equal(isLinkActive(new Date(now.getTime() + 1), now), true);
  assert.equal(isLinkActive(now, now), false);
});

test("referral needs an active link and another user", () => {
  const base = {
    referrerId: "a",
    expiresAt: new Date(now.getTime() + day),
    newUserId: "b",
    now,
  };
  assert.equal(canAttachReferral(base), true);
  assert.equal(canAttachReferral({ ...base, newUserId: "a" }), false);
  assert.equal(canAttachReferral({ ...base, expiresAt: now }), false);
});

test("premium periods stack at the end of the current one", () => {
  assert.deepEqual(getNextPremiumPeriod(null, now), {
    startsAt: now,
    endsAt: new Date(now.getTime() + 7 * day),
  });
  const past = new Date(now.getTime() - day);
  assert.equal(
    getNextPremiumPeriod(past, now).startsAt.getTime(),
    now.getTime(),
  );
  const future = new Date(now.getTime() + 3 * day);
  assert.deepEqual(getNextPremiumPeriod(future, now), {
    startsAt: future,
    endsAt: new Date(future.getTime() + 7 * day),
  });
});

test("referral premium is active only before its end", () => {
  assert.equal(isReferralPremiumActive(null, now), false);
  assert.equal(isReferralPremiumActive(now, now), false);
  assert.equal(isReferralPremiumActive(new Date(now.getTime() + 1), now), true);
});

test("banner shows at most once a week for non-premium users who never referred", () => {
  const n = now.getTime();
  const base = {
    hasReferred: false,
    isPremium: false,
    lastSeenAt: null,
    now: n,
  };
  assert.equal(shouldShowReferralBanner(base), true);
  assert.equal(
    shouldShowReferralBanner({ ...base, lastSeenAt: n - 6 * day }),
    false,
  );
  assert.equal(
    shouldShowReferralBanner({ ...base, lastSeenAt: n - 7 * day }),
    true,
  );
  assert.equal(shouldShowReferralBanner({ ...base, hasReferred: true }), false);
  assert.equal(shouldShowReferralBanner({ ...base, isPremium: true }), false);
});

test("invite codes accept only short url-safe tokens", () => {
  assert.equal(isReferralCode("a1cs_TQy"), true);
  assert.equal(isReferralCode("abc"), false);
  assert.equal(isReferralCode("bad code!"), false);
  assert.equal(isReferralCode("x".repeat(17)), false);
  assert.equal(isReferralCode(null), false);
});

test("sharing uses the native sheet and falls back to copying", async () => {
  const { shareReferralLink } =
    await import("../src/features/referral/presentation/share-referral-link");
  const link = { url: "https://keep.example/registro?ref=a1cs_TQy" };
  const copied: string[] = [];
  const writeText = async (value: string) => {
    copied.push(value);
  };
  assert.equal(
    await shareReferralLink(link, "Join me", {
      share: async () => {},
      writeText,
    }),
    "shared",
  );
  assert.equal(
    await shareReferralLink(link, "Join me", {
      share: async () => {
        throw new DOMException("", "AbortError");
      },
      writeText,
    }),
    "cancelled",
  );
  assert.deepEqual(copied, []);
  assert.equal(
    await shareReferralLink(link, "Join me", {
      share: async () => {
        throw new Error("not allowed");
      },
      writeText,
    }),
    "copied",
  );
  assert.equal(
    await shareReferralLink(link, "Join me", { writeText }),
    "copied",
  );
  assert.deepEqual(copied, [link.url, link.url]);
});

test("sharing inside the Android app uses the native bridge", async () => {
  const { shareReferralLink } =
    await import("../src/features/referral/presentation/share-referral-link");
  const link = { url: "https://keep.example/registro?ref=a1cs_TQy" };
  const shared: string[] = [];
  assert.equal(
    await shareReferralLink(link, "Join me:", {
      nativeShare: (text) => shared.push(text),
      share: async () => {
        throw new Error("WebView must not use the Web Share API");
      },
      writeText: async () => {
        throw new Error("must not copy");
      },
    }),
    "shared",
  );
  assert.deepEqual(shared, [`Join me: ${link.url}`]);
});
