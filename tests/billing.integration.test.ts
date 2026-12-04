import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { getPrismaClient } from "../src/core/database/prisma";
import { createBillingRepository } from "../src/features/billing/infrastructure/prisma-billing-repository";
import {
  getGooglePlayAccountId,
  syncSubscription,
} from "../src/features/billing/application/sync-subscription";
import {
  hasPremiumAccess,
  premiumBasePlanId,
  premiumProductId,
} from "../src/features/billing/domain/subscription";
import type { GooglePlayGateway } from "../src/features/billing/application/billing-contracts";
import { getTestAccessData } from "../src/features/tests/application/get-test-access-data";
import {
  getTestLockReason,
  createVocabularyQuestions,
} from "../src/features/tests/domain/vocabulary-test";
import { createPrismaStudyExamRepository } from "../src/features/tests/infrastructure/prisma-study-exam-repository";
import { createPrismaWordsRepository } from "../src/features/words/infrastructure/prisma-words-repository";
import { createPrismaDailyGoalsRepository } from "../src/features/home/infrastructure/prisma-daily-goals-repository";
import { createPrismaTestsRepository } from "../src/features/tests/infrastructure/prisma-tests-repository";
import { GET as getBillingStatus } from "../src/app/api/billing/status/route";
import { POST as verifyPurchase } from "../src/app/api/billing/verify/route";

test(
  "PostgreSQL scopes subscriptions, ignores old snapshots, allows premium tests and deletes purchases with the account",
  { timeout: 180000 },
  async () => {
    const prisma = getPrismaClient();
    const owner = randomUUID();
    const other = randomUUID();
    const token = randomUUID();
    const now = new Date();
    const expiry = new Date(now.getTime() + 86400000);
    const repository = createBillingRepository();
    const gateway: GooglePlayGateway = {
      async getPurchase() {
        return {
          accountId: getGooglePlayAccountId(owner),
          productId: premiumProductId,
          basePlanId: premiumBasePlanId,
          state: "SUBSCRIPTION_STATE_ACTIVE",
          expiresAt: expiry,
          autoRenewing: true,
          acknowledged: true,
          linkedPurchaseToken: null,
        };
      },
      async acknowledge() {
        throw new Error(
          "Already acknowledged purchase must not be acknowledged again.",
        );
      },
    };
    try {
      process.env.BETTER_AUTH_URL ||= "http://localhost:3000";
      process.env.BETTER_AUTH_SECRET ||= randomUUID() + randomUUID();
      assert.equal(
        (
          await getBillingStatus(
            new Request("http://localhost:3000/api/billing/status"),
          )
        ).status,
        401,
      );
      assert.equal(
        (
          await verifyPurchase(
            new Request("http://localhost:3000/api/billing/verify", {
              method: "POST",
              headers: { Origin: "https://foreign.example" },
            }),
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await verifyPurchase(
            new Request("http://localhost:3000/api/billing/verify", {
              method: "POST",
              headers: { Origin: "http://localhost:3000" },
            }),
          )
        ).status,
        401,
      );
      await prisma.user.createMany({
        data: [owner, other].map((id) => ({
          id,
          email: `${id}@example.com`,
          name: "Temporary billing fixture",
        })),
      });
      await repository.ensureAccountId(owner, getGooglePlayAccountId(owner));
      await syncSubscription(
        { userId: owner, purchaseToken: token },
        repository,
        gateway,
        now,
      );
      assert.equal(
        hasPremiumAccess(await repository.findCurrent(owner, now), now),
        true,
      );
      assert.equal(await repository.findCurrent(other, now), null);
      await assert.rejects(
        syncSubscription(
          { userId: other, purchaseToken: token },
          repository,
          gateway,
          now,
        ),
      );
      const current = await repository.findByToken(token);
      assert.ok(current);
      await repository.save(
        {
          ...current,
          state: "SUBSCRIPTION_STATE_ON_HOLD",
          lastVerifiedAt: new Date(now.getTime() + 2000),
        },
        null,
      );
      await repository.save(
        { ...current, lastVerifiedAt: new Date(now.getTime() + 1000) },
        null,
      );
      assert.equal(
        hasPremiumAccess(await repository.findCurrent(owner, now), now),
        false,
      );
      await repository.save(
        { ...current, lastVerifiedAt: new Date(now.getTime() + 3000) },
        null,
      );
      const replacementToken = randomUUID();
      await repository.save(
        {
          ...current,
          purchaseToken: replacementToken,
          state: "SUBSCRIPTION_STATE_PENDING",
          expiresAt: null,
          lastVerifiedAt: new Date(now.getTime() + 3500),
        },
        token,
      );
      assert.equal(
        hasPremiumAccess(await repository.findByToken(token), now),
        true,
      );
      await repository.save(
        {
          ...current,
          purchaseToken: replacementToken,
          lastVerifiedAt: new Date(now.getTime() + 4000),
        },
        token,
      );
      assert.equal(
        hasPremiumAccess(await repository.findByToken(token), now),
        false,
      );
      assert.equal(
        hasPremiumAccess(await repository.findByToken(replacementToken), now),
        true,
      );
      const word = await prisma.word.create({
        data: {
          userId: owner,
          word: "apple",
          translation: "maçã",
          wordKey: "apple",
          translationKey: "maca",
        },
      });
      const words = createPrismaWordsRepository(owner);
      const goals = createPrismaDailyGoalsRepository(owner);
      const tests = createPrismaTestsRepository(owner);
      const freeAccess = await getTestAccessData(words, goals, tests, now);
      assert.equal(
        getTestLockReason(
          { ...freeAccess, wordCount: freeAccess.words.length },
          now.getTime(),
        ),
        "goal",
      );
      const exams = createPrismaStudyExamRepository(owner);
      for (const time of [now, new Date(now.getTime() + 1000)]) {
        const access = await getTestAccessData(words, goals, tests, time, true);
        const attempt = await exams.open(
          access,
          createVocabularyQuestions(access.words, 1),
        );
        assert.ok(attempt);
        assert.equal(
          (
            await exams.complete(
              attempt.sessionId,
              [{ wordId: word.id, answer: "apple" }],
              time,
              true,
            )
          ).status,
          "completed",
        );
      }
      await prisma.user.delete({ where: { id: owner } });
      assert.equal(
        await prisma.playSubscription.count({
          where: { purchaseToken: token },
        }),
        0,
      );
      assert.equal(await prisma.user.count({ where: { id: other } }), 1);
      assert.equal(
        await prisma.playSubscription.count({ where: { userId: owner } }),
        0,
      );
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } });
      await prisma.$disconnect();
    }
  },
);
