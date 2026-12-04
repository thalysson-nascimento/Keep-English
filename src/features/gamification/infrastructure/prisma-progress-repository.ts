import "server-only";
import { getPrismaClient } from "@/core/database/prisma";
import type {
  ProgressRepository,
  StudyProgress,
} from "../application/progress-repository";

export function getProgressTotals(sums: {
  xp: number | null;
  stars: number | null;
  perfectTests: number | null;
}): StudyProgress {
  return {
    xp: sums.xp ?? 0,
    stars: sums.stars ?? 0,
    perfectTests: sums.perfectTests ?? 0,
  };
}

export function createPrismaProgressRepository(
  userId: string,
): ProgressRepository {
  return {
    async getTotals() {
      const result = await getPrismaClient().studyReward.aggregate({
        where: { userId },
        _sum: { xp: true, stars: true, perfectTests: true },
      });
      return getProgressTotals(result._sum);
    },
  };
}
