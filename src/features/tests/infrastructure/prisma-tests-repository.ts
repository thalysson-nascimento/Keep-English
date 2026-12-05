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
      return prisma.vocabularyTest.findMany({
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
            },
          },
        },
      });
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
