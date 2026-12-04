import "server-only";

import { getPrismaClient } from "@/core/database/prisma";
import type { RankingRepository } from "@/features/ranking/application/ranking-repository";
import { getProgressTotals } from "@/features/gamification/infrastructure/prisma-progress-repository";

export function createPrismaRankingRepository(): RankingRepository {
  const prisma = getPrismaClient();

  return {
    async findUsers() {
      const [users, rewards] = await Promise.all([
        prisma.user.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, avatar: true },
        }),
        prisma.studyReward.groupBy({
          by: ["userId"],
          _sum: { xp: true, stars: true, perfectTests: true },
        }),
      ]);
      const totals = new Map(
        rewards.map((reward) => [
          reward.userId,
          getProgressTotals(reward._sum),
        ]),
      );
      return users.map((user) => ({
        ...user,
        ...(totals.get(user.id) ?? { xp: 0, stars: 0, perfectTests: 0 }),
      }));
    },

    findRewardsCreatedSince(date) {
      return prisma.studyReward.findMany({
        where: { createdAt: { gte: date } },
        select: { userId: true, xp: true, stars: true, createdAt: true },
      });
    },
  };
}
