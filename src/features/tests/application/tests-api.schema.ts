import { z } from "zod";

const testRecordSchema = z.object({
  id: z.string().cuid(),
  score: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  completedAt: z.number().int(),
  stars: z.number().int().min(0).max(3).nullable().default(null),
  xp: z.number().int().nonnegative().nullable().default(null),
  attempts: z.number().int().positive().default(1),
  goal: z.number().int().positive().nullable().default(null),
});

export const testsOverviewResponseSchema = z.object({
  total: z.number().int().nonnegative(),
  bestScore: z.number().int().min(0).max(100).nullable(),
  averageScore: z.number().int().min(0).max(100).nullable(),
  latestScore: z.number().int().min(0).max(100).nullable(),
  records: z.array(testRecordSchema),
  access: z.object({
    unlimitedTests: z.boolean().default(false),
    cooldownBypass: z.boolean(),
    wordCount: z.number().int().nonnegative(),
    goal: z.number().int().positive().nullable(),
    todayWords: z.number().int().nonnegative(),
    lastTestAt: z.number().int().nullable(),
    now: z.number().int(),
  }),
});

export const testSessionResponseSchema = z.object({
  sessionId: z.string().uuid().nullable(),
  examId: z.string().cuid().nullable(),
  unlimitedTests: z.boolean().default(false),
  cooldownBypass: z.boolean(),
  words: z.array(
    z.object({
      id: z.string().cuid(),
      word: z.string(),
      translation: z.string(),
    }),
  ),
  goal: z.number().int().positive().nullable(),
  todayWords: z.number().int().nonnegative(),
  lastTestAt: z.number().int().nullable(),
  now: z.number().int(),
  questions: z.array(
    z.object({
      id: z.string().cuid(),
      word: z.string(),
      translation: z.string(),
      options: z.array(z.string()).length(4).nullable(),
    }),
  ),
});

export const testCompletionResponseSchema = z.object({
  status: z.literal("completed"),
  score: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  completedAt: z.number().int(),
  examId: z.string().cuid(),
  goal: z.number().int().positive(),
  stars: z.number().int().min(0).max(3),
  bestStars: z.number().int().min(0).max(3),
  earnedStars: z.number().int().min(0).max(3),
  earnedXp: z.number().int().nonnegative(),
  rewardedXp: z.number().int().nonnegative(),
  maxXp: z.number().int().positive(),
  attempts: z.number().int().positive(),
});

export const testCompletionResultSchema = z.discriminatedUnion("status", [
  testCompletionResponseSchema,
  z.object({ status: z.enum(["invalid", "words", "goal", "cooldown"]) }),
]);
