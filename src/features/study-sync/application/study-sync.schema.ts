import { z } from "zod";
import { getDateKey } from "@/features/home/domain/home-date";
import { wordInputSchema } from "@/features/words/application/word-input.schema";

export const maxSyncDays = 60;
export const maxSyncDeletions = 500;
export const maxSyncDayWords = 500;

const goalSchema = z.union([
  z.literal(3),
  z.literal(5),
  z.literal(10),
  z.literal(15),
  z.literal(20),
]);

const syncDaySchema = z
  .object({
    dateKey: z.iso.date(),
    // Goals reached on this day, in order. The server checks them against the words.
    goals: z.array(goalSchema).max(5),
    words: z
      .array(wordInputSchema.extend({ createdAt: z.number().int().positive() }))
      .max(maxSyncDayWords),
  })
  .refine(
    ({ dateKey, words }) =>
      words.every((word) => getDateKey(new Date(word.createdAt)) === dateKey),
    "Word outside its study day.",
  );

/** Study done on the device. Repeating the same request changes nothing. */
export const studySyncRequestSchema = z.object({
  // Account the data belongs to, so it never reaches another session. Not an authorization.
  accountId: z.string().max(100).nullable(),
  wordsVersion: z.string().max(100).nullable(),
  deletedWords: z.array(z.string().min(1).max(80)).max(maxSyncDeletions),
  days: z.array(syncDaySchema).max(maxSyncDays),
});

export type StudySyncRequest = z.infer<typeof studySyncRequestSchema>;

/** What the server holds after the request, for the device to show offline. */
export const studySnapshotSchema = z.object({
  accountId: z.string(),
  wordsVersion: z.string(),
  // Null when the device already has this version.
  words: z
    .array(
      z.object({
        id: z.string(),
        word: z.string(),
        translation: z.string(),
        example: z.string().nullable(),
        createdAt: z.number().int(),
        game: z.boolean(),
      }),
    )
    .nullable(),
  goals: z.array(z.object({ dateKey: z.string(), goal: z.number().int() })),
  completions: z.array(
    z.object({
      dateKey: z.string(),
      goal: z.number().int(),
      xp: z.number().int(),
    }),
  ),
  progress: z.object({
    xp: z.number().int(),
    stars: z.number().int(),
    perfectTests: z.number().int(),
  }),
  tests: z.object({
    unlimitedTests: z.boolean(),
    unlimitedWords: z.boolean().default(false),
    cooldownBypass: z.boolean(),
    lastTestAt: z.number().int().nullable(),
  }),
});

export type StudySnapshot = z.infer<typeof studySnapshotSchema>;
