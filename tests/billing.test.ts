import assert from "node:assert/strict";
import test from "node:test";
import {
  BillingError,
  type BillingRepository,
  type GooglePlayGateway,
  type GooglePlayPurchase,
} from "../src/features/billing/application/billing-contracts";
import {
  getGooglePlayAccountId,
  syncSubscription,
} from "../src/features/billing/application/sync-subscription";
import { verifyPurchaseSchema } from "../src/features/billing/application/billing-api.schema";
import {
  hasPremiumAccess,
  premiumBasePlanId,
  premiumProductId,
  type Subscription,
} from "../src/features/billing/domain/subscription";
import {
  getTestLockReason,
  getVocabularyTestQuestionCount,
} from "../src/features/tests/domain/vocabulary-test";

const now = new Date("2026-11-30T12:00:00Z");
const expiry = new Date(now.getTime() + 30 * 86400000);

function fixture(overrides: Partial<GooglePlayPurchase> = {}) {
  let purchase: GooglePlayPurchase = {
    accountId: getGooglePlayAccountId("owner"),
    productId: premiumProductId,
    basePlanId: premiumBasePlanId,
    state: "SUBSCRIPTION_STATE_ACTIVE",
    expiresAt: expiry,
    autoRenewing: true,
    acknowledged: false,
    linkedPurchaseToken: null,
    ...overrides,
  };
  const subscriptions = new Map<string, Subscription>();
  const events: string[] = [];
  const repository: BillingRepository = {
    async ensureAccountId() {},
    async findUserIdByAccountId(id) {
      return id === getGooglePlayAccountId("owner") ? "owner" : null;
    },
    async findByToken(token) {
      return subscriptions.get(token) ?? null;
    },
    async findCurrent(userId) {
      return (
        [...subscriptions.values()].find(
          (record) => record.userId === userId,
        ) ?? null
      );
    },
    async save(record) {
      events.push("persist");
      subscriptions.set(record.purchaseToken, record);
      return record;
    },
    async markAcknowledged(token) {
      events.push("acknowledged");
      const record = subscriptions.get(token);
      if (record) record.acknowledged = true;
    },
  };
  const gateway: GooglePlayGateway = {
    async getPurchase() {
      events.push("google");
      return purchase;
    },
    async acknowledge() {
      events.push("ack");
      purchase = { ...purchase, acknowledged: true };
    },
  };
  return {
    repository,
    gateway,
    subscriptions,
    events,
    setPurchase(next: Partial<GooglePlayPurchase>) {
      purchase = { ...purchase, ...next };
    },
  };
}

test("premium honors state and expiration, including canceled paid periods", () => {
  for (const state of ["ACTIVE", "IN_GRACE_PERIOD", "CANCELED"])
    assert.equal(
      hasPremiumAccess(
        { state: `SUBSCRIPTION_STATE_${state}`, expiresAt: expiry },
        now,
      ),
      true,
    );
  for (const state of ["PENDING", "PAUSED", "ON_HOLD", "EXPIRED", "UNKNOWN"])
    assert.equal(
      hasPremiumAccess(
        { state: `SUBSCRIPTION_STATE_${state}`, expiresAt: expiry },
        now,
      ),
      false,
    );
  assert.equal(
    hasPremiumAccess(
      { state: "SUBSCRIPTION_STATE_ACTIVE", expiresAt: now },
      now,
    ),
    false,
  );
  assert.equal(
    hasPremiumAccess(
      { state: "SUBSCRIPTION_STATE_ACTIVE", expiresAt: null },
      now,
    ),
    false,
  );
  assert.equal(hasPremiumAccess(null, now), false);
});

test("a verified purchase is persisted before acknowledgement and cannot be moved to another account", async () => {
  const f = fixture();
  const record = await syncSubscription(
    { userId: "owner", purchaseToken: "token" },
    f.repository,
    f.gateway,
    now,
  );
  assert.equal(record?.acknowledged, true);
  assert.deepEqual(f.events, ["google", "persist", "ack", "acknowledged"]);
  await assert.rejects(
    syncSubscription(
      { userId: "other", purchaseToken: "token" },
      f.repository,
      f.gateway,
      now,
    ),
    (error) =>
      error instanceof BillingError && error.code === "account_mismatch",
  );
  assert.equal(f.subscriptions.get("token")?.userId, "owner");
});

test("the server rejects foreign account identifiers and different products or base plans", async () => {
  for (const override of [
    { accountId: getGooglePlayAccountId("other") },
    { accountId: null },
    { productId: "different-product" },
    { basePlanId: "yearly" },
  ]) {
    const f = fixture(override);
    await assert.rejects(
      syncSubscription(
        { userId: "owner", purchaseToken: "token" },
        f.repository,
        f.gateway,
        now,
      ),
      BillingError,
    );
    assert.equal(f.subscriptions.size, 0);
    assert.ok(!f.events.includes("ack"));
  }
  assert.equal(
    verifyPurchaseSchema.safeParse({
      purchaseToken: "token",
      userId: "owner",
      premium: true,
    }).success,
    false,
  );
});

test("pending payments never grant or acknowledge premium; notifications re-fetch current state", async () => {
  const f = fixture({ state: "SUBSCRIPTION_STATE_PENDING", expiresAt: null });
  const pending = await syncSubscription(
    { purchaseToken: "token" },
    f.repository,
    f.gateway,
    now,
  );
  assert.equal(hasPremiumAccess(pending, now), false);
  assert.ok(!f.events.includes("ack"));
  f.setPurchase({ state: "SUBSCRIPTION_STATE_ACTIVE", expiresAt: expiry });
  const active = await syncSubscription(
    { purchaseToken: "token" },
    f.repository,
    f.gateway,
    now,
  );
  assert.equal(hasPremiumAccess(active, now), true);
  await syncSubscription(
    { purchaseToken: "token" },
    f.repository,
    f.gateway,
    now,
  );
  assert.equal(f.subscriptions.size, 1);
  assert.equal(f.events.filter((event) => event === "ack").length, 1);
  f.setPurchase({ state: "SUBSCRIPTION_STATE_CANCELED", autoRenewing: false });
  const canceled = await syncSubscription(
    { purchaseToken: "token" },
    f.repository,
    f.gateway,
    now,
  );
  assert.equal(hasPremiumAccess(canceled, now), true);
  f.setPurchase({ state: "SUBSCRIPTION_STATE_EXPIRED" });
  assert.equal(
    hasPremiumAccess(
      await syncSubscription(
        { purchaseToken: "token" },
        f.repository,
        f.gateway,
        now,
      ),
      now,
    ),
    false,
  );
});

test("notifications for deleted or unknown accounts do not create entitlements", async () => {
  const f = fixture({ accountId: getGooglePlayAccountId("deleted") });
  assert.equal(
    await syncSubscription(
      { purchaseToken: "token" },
      f.repository,
      f.gateway,
      now,
    ),
    null,
  );
  assert.equal(f.subscriptions.size, 0);
});

test("premium tests need saved words but not a daily goal or cooldown", () => {
  const access = {
    wordCount: 10,
    goal: null,
    todayWords: 0,
    lastTestAt: now.getTime(),
  };
  assert.equal(getTestLockReason(access, now.getTime()), "goal");
  assert.equal(
    getTestLockReason({ ...access, unlimitedTests: true }, now.getTime()),
    null,
  );
  assert.equal(
    getTestLockReason(
      { ...access, unlimitedTests: true, wordCount: 0 },
      now.getTime(),
    ),
    "words",
  );
  assert.equal(getVocabularyTestQuestionCount(null, 10, true), 5);
  assert.equal(getVocabularyTestQuestionCount(null, 2, true), 2);
  assert.equal(getVocabularyTestQuestionCount(20, 10, true), 10);
});
