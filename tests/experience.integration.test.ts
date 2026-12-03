import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { getPrismaClient } from "../src/core/database/prisma";
import { getHomeHeaderData } from "../src/features/home/application/get-home-data";
import { getWeeklyRanking } from "../src/features/ranking/application/weekly-ranking";
import { createPrismaRankingRepository } from "../src/features/ranking/infrastructure/prisma-ranking-repository";
import { createPrismaTestsRepository } from "../src/features/tests/infrastructure/prisma-tests-repository";
import { createPrismaWordsRepository } from "../src/features/words/infrastructure/prisma-words-repository";

test(
  "PostgreSQL uses the same XP rule for total and weekly progress, scoped to each account",
  { timeout: 180000 },
  async () => {
    const prisma = getPrismaClient();
    const owner = randomUUID();
    const other = randomUUID();
    const now = new Date("2026-12-02T17:00:00Z");
    const old = new Date("2026-11-20T17:00:00Z");
    const firstDay = new Date("2026-11-26T03:00:00Z");
    const beforeFirstDay = new Date(firstDay.getTime() - 1);
    const words = createPrismaWordsRepository(owner);
    const tests = createPrismaTestsRepository(owner);
    const ranking = createPrismaRankingRepository();

    async function assertXp(totalXp: number, weeklyXp: number) {
      const [header, weekly] = await Promise.all([
        getHomeHeaderData(words, tests, now),
        getWeeklyRanking(ranking, owner, now),
      ]);
      assert.equal(header.xp, totalXp);
      assert.equal(weekly.currentUser.total, weeklyXp);
      assert.deepEqual(weekly.comparison.dayKeys, [
        "2026-11-26",
        "2026-11-27",
        "2026-11-28",
        "2026-11-29",
        "2026-11-30",
        "2026-12-01",
        "2026-12-02",
      ]);
    }

    try {
      await prisma.user.createMany({
        data: [owner, other].map((id) => ({
          id,
          email: `${id}@example.com`,
          name: "Temporary XP fixture",
        })),
      });
      assert.deepEqual(await getHomeHeaderData(words, tests, now), {
        xp: 0,
        streak: 0,
      });

      await prisma.word.createMany({
        data: [old, beforeFirstDay, firstDay, now, now].map(
          (createdAt, index) => ({
            userId: owner,
            word: `owner-${index}`,
            wordKey: `owner-${index}`,
            translation: `translation-${index}`,
            translationKey: `translation-${index}`,
            createdAt,
          }),
        ),
      });
      await prisma.vocabularyTest.createMany({
        data: [
          { userId: owner, score: 4, total: 5, completedAt: beforeFirstDay },
          { userId: owner, score: 7, total: 10, completedAt: firstDay },
          { userId: other, score: 20, total: 20, completedAt: now },
        ],
      });
      await prisma.dailyGoalCompletion.create({
        data: { userId: owner, dateKey: "2026-12-02", goal: 5, xp: 365 },
      });

      // Historical activity counts in the header; only the seven local dates count in the ranking.
      // Another account's test and legacy goal bonuses must not inflate the owner's XP.
      await assertXp(105, 65);
      assert.deepEqual(await getHomeHeaderData(words, tests, now), {
        xp: 105,
        streak: 1,
      });
      assert.equal(
        await createPrismaTestsRepository(other).getTotalCorrectAnswers(),
        20,
      );

      const addedWord = await prisma.word.create({
        data: {
          userId: owner,
          word: "new-word",
          wordKey: "new-word",
          translation: "nova palavra",
          translationKey: "nova palavra",
          createdAt: now,
        },
        select: { id: true },
      });
      await assertXp(115, 75);
      assert.equal(
        await createPrismaWordsRepository(other).delete(addedWord.id),
        false,
      );
      await assertXp(115, 75);
      assert.equal(await words.delete(addedWord.id), true);
      await assertXp(105, 65);

      assert.equal(
        await tests.recordCompletion({ score: 2, total: 5, completedAt: now }),
        true,
      );
      await assertXp(115, 75);
      // Reading the two views again must not award points a second time.
      await assertXp(115, 75);
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } });
      await prisma.$disconnect();
    }
  },
);
