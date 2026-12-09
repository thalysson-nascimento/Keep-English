import "server-only";
import type { Prisma } from "@prisma/client";
import { getDateStart } from "@/features/home/domain/home-date";
import { convertReferral } from "@/features/referral/infrastructure/prisma-referral-repository";
import { getDailyGoalReward } from "../domain/study-rewards";

// Serialize study mutations per account, including parallel requests from different devices.
export async function lockStudyAccount(
  transaction: Prisma.TransactionClient,
  userId: string,
) {
  await transaction.$queryRaw`SELECT TRUE AS locked FROM pg_advisory_xact_lock(hashtext(${userId}))`;
}

export function countWordsOnDay(
  transaction: Prisma.TransactionClient,
  userId: string,
  dateKey: string,
) {
  return transaction.word.count({
    where: { userId, source: null, createdAt: { gte: getDateStart(dateKey) } },
  });
}

export async function rewardDailyGoal(
  transaction: Prisma.TransactionClient,
  userId: string,
  dateKey: string,
  goal: number,
) {
  const existing = await transaction.dailyGoalCompletion.findFirst({
    where: { userId, dateKey },
    select: { id: true },
  });
  if (existing) return;
  const count = await countWordsOnDay(transaction, userId, dateKey);
  if (count < goal) return;
  const xp = getDailyGoalReward(goal);
  const completion = await transaction.dailyGoalCompletion.create({
    data: { userId, dateKey, goal, xp },
    select: { id: true },
  });
  await convertReferral(transaction, userId, new Date());
  await transaction.studyReward.create({
    data: {
      userId,
      key: `daily:${userId}:${dateKey}`,
      kind: "DAILY_GOAL_COMPLETED",
      sourceId: completion.id,
      xp,
    },
  });
}
