import "server-only";
import { getPrismaClient } from "@/core/database/prisma";
import { getTestStars } from "@/features/gamification/domain/study-rewards";
import { lockStudyAccount } from "@/features/gamification/infrastructure/study-transactions";
import type {
  GameLevelResult,
  GamesStatus,
} from "../application/games-api.schema";
import { normalizeWord } from "@/features/words/application/words-service";
import { findGame, games } from "../domain/game-catalog";
import {
  fillSentence,
  getGameReward,
  isLevelUnlocked,
  levelSizes,
  scoreLevel,
  type GameAnswer,
} from "../domain/game-rules";

export async function getGamesStatus(userId: string): Promise<GamesStatus> {
  const prisma = getPrismaClient();
  const [levels, hits] = await Promise.all([
    prisma.gameLevelProgress.findMany({
      where: { userId },
      select: { gameId: true, level: true, bestStars: true },
    }),
    prisma.gameWordHit.groupBy({
      by: ["gameId"],
      where: { userId },
      _count: { _all: true },
    }),
  ]);
  const hitsByGame = new Map(hits.map((hit) => [hit.gameId, hit._count._all]));

  return {
    correctWords: hits.reduce((sum, hit) => sum + hit._count._all, 0),
    games: games.map((game) => {
      const bestStars: Record<number, number> = {};
      for (const level of levels.filter((entry) => entry.gameId === game.id))
        bestStars[level.level] = level.bestStars;
      return {
        id: game.id,
        correctWords: hitsByGame.get(game.id) ?? 0,
        levels: levelSizes.map((size, index) => ({
          level: index + 1,
          size,
          bestStars: bestStars[index + 1] ?? 0,
          unlocked: isLevelUnlocked(index + 1, bestStars),
        })),
      };
    }),
  };
}

export async function submitGameLevel(
  userId: string,
  gameId: string,
  level: number,
  answers: readonly GameAnswer[],
): Promise<GameLevelResult> {
  const game = findGame(gameId);
  const result = game && scoreLevel(game, level, answers);
  if (!game || !result) return { status: "invalid" };
  const { score, total, correctIds } = result;
  const stars = getTestStars(score, total);

  return getPrismaClient().$transaction(
    async (transaction) => {
      await lockStudyAccount(transaction, userId);
      const saved = await transaction.gameLevelProgress.findMany({
        where: { userId, gameId, level: { in: [level - 1, level] } },
        select: { level: true, bestStars: true, bestScore: true },
      });
      const bestStars: Record<number, number> = {};
      for (const entry of saved) bestStars[entry.level] = entry.bestStars;
      if (!isLevelUnlocked(level, bestStars)) return { status: "locked" };

      const previousBest = bestStars[level] ?? 0;
      const nextBest = Math.max(previousBest, stars);
      const previousScore =
        saved.find((entry) => entry.level === level)?.bestScore ?? 0;
      const progress = await transaction.gameLevelProgress.upsert({
        where: { userId_gameId_level: { userId, gameId, level } },
        create: {
          userId,
          gameId,
          level,
          bestStars: nextBest,
          bestScore: score,
          total,
        },
        update: {
          bestStars: nextBest,
          bestScore: Math.max(previousScore, score),
          total,
        },
        select: { id: true },
      });
      const earnedXp =
        getGameReward(total, nextBest) - getGameReward(total, previousBest);
      const earnedStars = nextBest - previousBest;
      if (earnedStars > 0) {
        await transaction.studyReward.create({
          data: {
            userId,
            key: `game:${userId}:${gameId}:${level}:${nextBest}`,
            kind: "GAME_LEVEL",
            sourceId: progress.id,
            xp: earnedXp,
            stars: earnedStars,
          },
        });
      }
      await transaction.gameWordHit.createMany({
        data: correctIds.map((wordId) => ({ userId, gameId, wordId })),
        skipDuplicates: true,
      });
      // Learned words join the word list; words saved by hand stay untouched.
      await transaction.word.createMany({
        data: game.words
          .filter((word) => correctIds.includes(word.id))
          .map((word) => ({
            userId,
            word: word.en,
            wordKey: normalizeWord(word.en),
            translation: word.pt,
            translationKey: normalizeWord(word.pt),
            example: fillSentence(word),
            source: "game",
          })),
        skipDuplicates: true,
      });

      return {
        status: "ok",
        score,
        total,
        stars,
        bestStars: nextBest,
        earnedXp,
        earnedStars,
        nextUnlocked: isLevelUnlocked(level + 1, { [level]: nextBest }),
      };
    },
    { maxWait: 30000, timeout: 15000 },
  );
}
