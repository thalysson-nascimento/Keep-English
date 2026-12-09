import { z } from "zod";

export const gamesStatusSchema = z.object({
  correctWords: z.number().int().min(0),
  games: z.array(
    z.object({
      id: z.string(),
      correctWords: z.number().int().min(0),
      levels: z.array(
        z.object({
          level: z.number().int(),
          size: z.number().int(),
          bestStars: z.number().int().min(0).max(3),
          unlocked: z.boolean(),
        }),
      ),
    }),
  ),
});

export const gameSubmissionSchema = z.object({
  answers: z
    .array(
      z.object({
        wordId: z.string().min(1).max(40),
        answer: z.string().max(80),
      }),
    )
    .min(1)
    .max(20),
});

export const gameLevelResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("invalid") }),
  z.object({ status: z.literal("locked") }),
  z.object({
    status: z.literal("ok"),
    score: z.number().int(),
    total: z.number().int(),
    stars: z.number().int().min(0).max(3),
    bestStars: z.number().int().min(0).max(3),
    earnedXp: z.number().int().min(0),
    earnedStars: z.number().int().min(0),
    nextUnlocked: z.boolean(),
  }),
]);

export type GamesStatus = z.infer<typeof gamesStatusSchema>;
export type GameLevelResult = z.infer<typeof gameLevelResultSchema>;
