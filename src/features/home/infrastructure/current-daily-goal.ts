import "server-only";

import type { Prisma } from "@prisma/client";
import type { DailyGoal } from "../application/daily-goals-repository";

export async function findCurrentDailyGoal(
  prisma: Prisma.TransactionClient,
  userId: string,
  dateKey: string,
): Promise<DailyGoal | null> {
  const configured = await prisma.dailyGoal.findUnique({
    where: { userId_dateKey: { userId, dateKey } },
    select: { dateKey: true, goal: true },
  });
  if (configured) return configured;

  // Older versions could complete a carried goal without creating today's goal row.
  return prisma.dailyGoalCompletion.findFirst({
    where: { userId, dateKey },
    orderBy: [{ completedAt: "desc" }, { id: "desc" }],
    select: { dateKey: true, goal: true },
  });
}
