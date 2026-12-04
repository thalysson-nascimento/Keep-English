import "server-only";

import type { DailyGoalsRepository } from "@/features/home/application/daily-goals-repository";
import { getPrismaClient } from "@/core/database/prisma";
import { lockStudyAccount } from "@/features/gamification/infrastructure/study-transactions";
import { shiftDateKey } from "../domain/home-date";

export function createPrismaDailyGoalsRepository(
  userId: string,
): DailyGoalsRepository {
  const prisma = getPrismaClient();

  return {
    async findSince(dateKey) {
      const [previous, following] = await Promise.all([
        prisma.dailyGoal.findFirst({
          where: { userId, dateKey: { lt: dateKey } },
          orderBy: { dateKey: "desc" },
          select: { dateKey: true, goal: true },
        }),
        prisma.dailyGoal.findMany({
          where: { userId, dateKey: { gte: dateKey } },
          orderBy: { dateKey: "asc" },
          select: { dateKey: true, goal: true },
        }),
      ]);
      return previous ? [previous, ...following] : following;
    },

    async findLatestCompletion(dateKey) {
      const [completion, reward] = await Promise.all([
        prisma.dailyGoalCompletion.findFirst({
          where: { userId, dateKey },
          orderBy: [{ completedAt: "desc" }, { id: "desc" }],
          select: { dateKey: true, goal: true, xp: true, completedAt: true },
        }),
        prisma.studyReward.findUnique({
          where: { key: `daily:${userId}:${dateKey}` },
          select: { xp: true },
        }),
      ]);
      return completion ? { ...completion, xp: reward?.xp ?? 0 } : null;
    },

    findToday(dateKey) {
      return prisma.dailyGoal.findFirst({
        where: { userId, dateKey: { lte: dateKey } },
        orderBy: { dateKey: "desc" },
        select: { dateKey: true, goal: true },
      });
    },

    async save(dateKey, goal) {
      await prisma.$transaction(
        async (transaction) => {
          await lockStudyAccount(transaction, userId);
          const active = await transaction.dailyGoal.findFirst({
            where: { userId, dateKey: { lte: dateKey } },
            orderBy: { dateKey: "desc" },
            select: { id: true },
          });
          const effectiveDate = active ? shiftDateKey(dateKey, 1) : dateKey;
          await transaction.dailyGoal.upsert({
            where: { userId_dateKey: { userId, dateKey: effectiveDate } },
            create: { userId, dateKey: effectiveDate, goal },
            update: { goal },
            select: { id: true },
          });
        },
        { maxWait: 30000, timeout: 15000 },
      );
    },
  };
}
