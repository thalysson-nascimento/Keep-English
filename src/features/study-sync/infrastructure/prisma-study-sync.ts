import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/core/database/prisma";
import { createPrismaProgressRepository } from "@/features/gamification/infrastructure/prisma-progress-repository";
import {
  countWordsOnDay,
  lockStudyAccount,
  rewardDailyGoal,
} from "@/features/gamification/infrastructure/study-transactions";
import { getDateKey, shiftDateKey } from "@/features/home/domain/home-date";
import { createPrismaDailyGoalsRepository } from "@/features/home/infrastructure/prisma-daily-goals-repository";
import { getHomeTestAccess } from "@/features/tests/infrastructure/home-test-access";
import { normalizeWord } from "@/features/words/application/words-service";
import type {
  StudySnapshot,
  StudySyncRequest,
} from "../application/study-sync.schema";

/** Older goals keep their words but no longer pay: the date comes from the device clock. */
const rewardedDays = 30;

type SyncDay = StudySyncRequest["days"][number];

/**
 * Unique keys make a repeated request harmless: words by account and key, completions by account, day and goal,
 * and the daily reward by account and day.
 */
export async function applyStudySync(
  userId: string,
  { days, deletedWords }: StudySyncRequest,
  now: Date,
): Promise<void> {
  if (!days.length && !deletedWords.length) return;
  const oldestRewarded = shiftDateKey(getDateKey(now), -rewardedDays);
  const ordered = days.toSorted((a, b) => a.dateKey.localeCompare(b.dateKey));

  await getPrismaClient().$transaction(
    async (transaction) => {
      await lockStudyAccount(transaction, userId);
      // First, because a word can be removed and added again before the device syncs.
      if (deletedWords.length)
        await transaction.word.deleteMany({
          where: { userId, wordKey: { in: deletedWords } },
        });
      for (const day of ordered) {
        await saveWords(transaction, userId, day);
        if (day.dateKey >= oldestRewarded)
          await saveGoals(transaction, userId, day);
      }
    },
    { maxWait: 30000, timeout: 30000 },
  );
}

async function saveWords(
  transaction: Prisma.TransactionClient,
  userId: string,
  { words }: SyncDay,
) {
  await transaction.word.createMany({
    data: words.map(({ word, translation, example, createdAt }) => ({
      userId,
      word,
      translation,
      example,
      wordKey: normalizeWord(word),
      translationKey: normalizeWord(translation),
      createdAt: new Date(createdAt),
    })),
    skipDuplicates: true,
  });
}

async function saveGoals(
  transaction: Prisma.TransactionClient,
  userId: string,
  { dateKey, goals }: SyncDay,
) {
  const count = await countWordsOnDay(transaction, userId, dateKey);
  const reached = goals.filter((goal) => goal <= count);
  if (!reached.length) return;
  for (const goal of reached)
    await rewardDailyGoal(transaction, userId, dateKey, goal);

  // The same day can have a bigger goal from the site or another device.
  const goal = Math.max(...reached);
  const key = { userId, dateKey };
  const saved = await transaction.dailyGoal.findUnique({
    where: { userId_dateKey: key },
    select: { goal: true },
  });
  if (saved && saved.goal >= goal) return;
  await transaction.dailyGoal.upsert({
    where: { userId_dateKey: key },
    create: { ...key, goal },
    update: { goal },
    select: { id: true },
  });
}

// shortcut: sends the whole vocabulary whenever it changes; send only the changes if accounts reach many thousands of words.
async function getWords(userId: string, knownVersion: string | null) {
  const records = await getPrismaClient().word.findMany({
    where: { userId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      word: true,
      translation: true,
      example: true,
      createdAt: true,
      source: true,
    },
  });
  const words = records.map(({ createdAt, source, ...word }) => ({
    ...word,
    createdAt: createdAt.getTime(),
    game: source !== null,
  }));
  const wordsVersion = createHash("sha256")
    .update(JSON.stringify(words))
    .digest("base64url");
  return { wordsVersion, words: wordsVersion === knownVersion ? null : words };
}

export async function getStudySnapshot(
  userId: string,
  wordsVersion: string | null,
  now: Date,
): Promise<StudySnapshot> {
  const today = getDateKey(now);
  const [words, goals, completions, progress, tests] = await Promise.all([
    getWords(userId, wordsVersion),
    // Same range the Home chart uses.
    createPrismaDailyGoalsRepository(userId).findSince(shiftDateKey(today, -6)),
    getPrismaClient().dailyGoalCompletion.findMany({
      where: { userId, dateKey: { gte: today } },
      select: { dateKey: true, goal: true, xp: true },
    }),
    createPrismaProgressRepository(userId).getTotals(),
    getHomeTestAccess(userId, now),
  ]);

  return { accountId: userId, ...words, goals, completions, progress, tests };
}
