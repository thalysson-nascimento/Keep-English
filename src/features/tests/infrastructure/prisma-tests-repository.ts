import "server-only";

import type {
  StoredVocabularyTestResult,
  TestsRepository,
} from "@/features/tests/application/tests-repository";
import { getPrismaClient } from "@/core/database/prisma";

export function createPrismaTestsRepository(userId: string): TestsRepository {
  const prisma = getPrismaClient();

  return {
    async findAll(): Promise<StoredVocabularyTestResult[]> {
      const tests = await prisma.vocabularyTest.findMany({
        where: { userId },
        orderBy: { completedAt: "desc" },
        select: {
          id: true,
          score: true,
          total: true,
          completedAt: true,
          examId: true,
          stars: true,
          earnedXp: true,
          exam: {
            select: {
              goal: true,
              bestStars: true,
              rewardedXp: true,
              attemptCount: true,
              tests: {
                orderBy: { score: "desc" },
                take: 1,
                select: { score: true },
              },
            },
          },
        },
      });
      return tests.map(({ exam, ...result }) => ({
        ...result,
        exam: exam
          ? {
              goal: exam.goal,
              bestStars: exam.bestStars,
              rewardedXp: exam.rewardedXp,
              attemptCount: exam.attemptCount,
              bestScore: exam.tests[0]?.score ?? result.score,
            }
          : null,
      }));
    },

    async findLatestCompletion(): Promise<Date | null> {
      const test = await prisma.vocabularyTest.findFirst({
        where: { userId },
        orderBy: { completedAt: "desc" },
        select: { completedAt: true },
      });

      return test?.completedAt ?? null;
    },

    async findRewardForTest(completedAt, now) {
      const reward = await prisma.rewardedTestAccess.findFirst({
        where: {
          userId,
          forTestAt: completedAt,
          verifiedAt: { not: null },
          consumedAt: null,
          expiresAt: { gt: now },
        },
        select: { id: true },
      });
      return reward !== null;
    },
  };
}
