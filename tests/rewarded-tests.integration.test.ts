import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { getPrismaClient } from "../src/core/database/prisma";
import { createPrismaTestsRepository } from "../src/features/tests/infrastructure/prisma-tests-repository";
import { getTestsOverviewData } from "../src/features/tests/application/get-tests-overview";
import { getTestLockReason } from "../src/features/tests/domain/vocabulary-test";
import { createPrismaWordsRepository } from "../src/features/words/infrastructure/prisma-words-repository";
import { createPrismaDailyGoalsRepository } from "../src/features/home/infrastructure/prisma-daily-goals-repository";
import { getDateKey } from "../src/features/home/domain/home-date";
import {
  confirmReward,
  createRewardRequest,
  getRewardStatus,
} from "../src/features/tests/infrastructure/rewarded-test-access";

test(
  "PostgreSQL reward is scoped, verified, consumed once and deleted with the account",
  { timeout: 180000 },
  async () => {
    const prisma = getPrismaClient();
    const ownerId = randomUUID();
    const otherId = randomUUID();
    const now = new Date();
    const previousTest = new Date(now.getTime() - 60_000);
    try {
      await prisma.user.create({
        data: {
          id: ownerId,
          name: "Temporary reward test",
          email: `${ownerId}@example.com`,
        },
      });
      await prisma.user.create({
        data: {
          id: otherId,
          name: "Temporary reward control",
          email: `${otherId}@example.com`,
        },
      });
      await prisma.$transaction([
        prisma.vocabularyTest.create({
          data: {
            userId: ownerId,
            score: 1,
            total: 1,
            completedAt: previousTest,
          },
        }),
        prisma.word.create({
          data: {
            userId: ownerId,
            word: "apple",
            wordKey: "apple",
            translation: "maçã",
            translationKey: "maca",
            createdAt: now,
          },
        }),
        prisma.dailyGoal.create({
          data: { userId: ownerId, dateKey: getDateKey(now), goal: 1 },
        }),
      ]);
      const request = await createRewardRequest(ownerId, previousTest);
      const owner = createPrismaTestsRepository(ownerId);
      const other = createPrismaTestsRepository(otherId);
      const overview = () =>
        getTestsOverviewData(
          owner,
          createPrismaWordsRepository(ownerId),
          createPrismaDailyGoalsRepository(ownerId),
          now,
        );
      const beforeReward = await overview();
      assert.equal(beforeReward.access.cooldownBypass, false);
      assert.equal(
        getTestLockReason(beforeReward.access, now.getTime()),
        "cooldown",
      );
      assert.equal(await owner.findRewardForTest(previousTest, now), false);
      assert.equal(await getRewardStatus(otherId, request.id, now), "pending");
      assert.equal(
        await other.recordCompletion(
          { score: 1, total: 1, completedAt: now },
          previousTest,
        ),
        false,
      );
      const transactionId = randomUUID();
      assert.equal(await confirmReward(request.id, transactionId, now), true);
      assert.equal(await confirmReward(request.id, transactionId, now), true);
      assert.equal(
        await confirmReward(randomUUID(), transactionId, now),
        false,
      );
      assert.equal(await owner.findRewardForTest(previousTest, now), true);
      const rewardedOverview = await overview();
      assert.equal(rewardedOverview.access.cooldownBypass, true);
      assert.equal(
        getTestLockReason(rewardedOverview.access, now.getTime()),
        null,
      );
      assert.equal(
        await owner.findRewardForTest(
          previousTest,
          new Date(now.getTime() + 31 * 60_000),
        ),
        false,
      );
      const results = await Promise.all([
        owner.recordCompletion(
          { score: 1, total: 1, completedAt: now },
          previousTest,
        ),
        owner.recordCompletion(
          { score: 1, total: 1, completedAt: now },
          previousTest,
        ),
      ]);
      assert.equal(results.filter(Boolean).length, 1);
      assert.equal(
        await prisma.vocabularyTest.count({ where: { userId: ownerId } }),
        2,
      );
      assert.equal(await owner.findRewardForTest(previousTest, now), false);
      const afterCompletion = await overview();
      assert.equal(afterCompletion.access.cooldownBypass, false);
      assert.equal(
        getTestLockReason(afterCompletion.access, now.getTime()),
        "cooldown",
      );
      await prisma.user.delete({ where: { id: ownerId } });
      assert.equal(
        await prisma.rewardedTestAccess.count({ where: { userId: ownerId } }),
        0,
      );
      assert.equal(await prisma.user.count({ where: { id: otherId } }), 1);
    } finally {
      try {
        await prisma.user.deleteMany({
          where: { id: { in: [ownerId, otherId] } },
        });
      } finally {
        await prisma.$disconnect();
      }
    }
  },
);
