import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { findGame } from "../src/features/games/domain/game-catalog";
import { getLevelWords } from "../src/features/games/domain/game-rules";
import {
  getGamesStatus,
  submitGameLevel,
} from "../src/features/games/infrastructure/prisma-games-repository";
import { createPrismaProgressRepository } from "../src/features/gamification/infrastructure/prisma-progress-repository";
import {
  getDateKey,
  getDateStart,
} from "../src/features/home/domain/home-date";
import { createPrismaWordsRepository } from "../src/features/words/infrastructure/prisma-words-repository";
import { wordResponseSchema } from "../src/features/words/application/words-api.schema";

function answersFor(level: number, wrong = 0) {
  return getLevelWords(findGame("body")!, level)!.map((word, i) => ({
    wordId: word.id,
    answer: i < wrong ? "nope" : word.en,
  }));
}

test(
  "game levels score, unlock, reward once and count correct words",
  { timeout: 300000 },
  async () => {
    const connectionString =
      process.env.DATABASE_URL ?? process.env.DATABASE_URL_POOLED;
    assert.ok(connectionString);
    const schema = `keep_english_games_${randomUUID().replaceAll("-", "")}`;
    const sql = new pg.Client({ connectionString });
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString, max: 4 }, { schema }),
    });
    const globals = globalThis as typeof globalThis & { prisma?: PrismaClient };
    const previous = globals.prisma;
    let schemaCreated = false;
    try {
      await sql.connect();
      await sql.query(`CREATE SCHEMA "${schema}"`);
      schemaCreated = true;
      await sql.query(`SET search_path TO "${schema}"`);
      const migrations = (await readdir("prisma/migrations"))
        .filter((name) => /^\d+_/.test(name))
        .sort();
      const legacyId = randomUUID();
      for (const name of migrations) {
        // A correct answer saved before game words joined the word list.
        if (name === "20261209100000_game_words")
          await sql.query(
            `INSERT INTO "User" ("id", "name", "email", "updatedAt") VALUES ($1, 'Legacy player', $1 || '@example.com', now());
             INSERT INTO "GameWordHit" ("id", "userId", "gameId", "wordId") VALUES ('cmlegacyhit0000000000000', $1, 'body', 'hand')`.replace(
              /\$1/g,
              `'${legacyId}'`,
            ),
          );
        const migration = await readFile(
          `prisma/migrations/${name}/migration.sql`,
          "utf8",
        );
        await sql.query(
          migration.replace('CREATE SCHEMA IF NOT EXISTS "public";', ""),
        );
      }
      globals.prisma = prisma;
      // The backfilled word must be readable by the words API.
      const [legacyWord] =
        await createPrismaWordsRepository(legacyId).findRecent(5);
      assert.equal(legacyWord?.word, "hand");
      assert.ok(
        wordResponseSchema.safeParse({
          ...legacyWord,
          createdAt: legacyWord?.createdAt.toISOString(),
        }).success,
      );
      const userId = randomUUID();
      await prisma.user.create({
        data: {
          id: userId,
          name: "Isolated game fixture",
          email: `${userId}@example.com`,
        },
      });
      const progress = createPrismaProgressRepository(userId);
      const words = createPrismaWordsRepository(userId);
      // A word the user already saved by hand is kept as it is.
      await prisma.word.create({
        data: {
          userId,
          word: "hand",
          wordKey: "hand",
          translation: "mão (minha)",
          translationKey: "mao (minha)",
        },
      });

      assert.deepEqual(
        await submitGameLevel(userId, "body", 2, answersFor(2)),
        {
          status: "locked",
        },
      );
      assert.deepEqual(
        await submitGameLevel(userId, "nope", 1, answersFor(1)),
        {
          status: "invalid",
        },
      );
      assert.deepEqual(
        await submitGameLevel(userId, "body", 1, answersFor(1).slice(1)),
        { status: "invalid" },
      );

      // 5/6 = 83%: one star, 12 XP, level 2 stays locked.
      const partial = await submitGameLevel(
        userId,
        "body",
        1,
        answersFor(1, 1),
      );
      assert.deepEqual(partial, {
        status: "ok",
        score: 5,
        total: 6,
        stars: 1,
        bestStars: 1,
        earnedXp: 12,
        earnedStars: 1,
        nextUnlocked: false,
      });
      const perfect = await submitGameLevel(userId, "body", 1, answersFor(1));
      assert.equal(perfect.status === "ok" && perfect.earnedXp, 12);
      assert.equal(perfect.status === "ok" && perfect.nextUnlocked, true);
      // Replaying a perfect level pays nothing more.
      const replay = await submitGameLevel(userId, "body", 1, answersFor(1));
      assert.equal(replay.status === "ok" && replay.earnedXp, 0);
      assert.deepEqual(await progress.getTotals(), {
        xp: 24,
        stars: 3,
        perfectTests: 0,
      });

      const status = await getGamesStatus(userId);
      const body = status.games.find((game) => game.id === "body")!;
      assert.equal(status.correctWords, 6);
      // Correct game words join the word list but not the daily counts.
      assert.equal(await words.getCount(), 6);
      assert.equal(
        await words.countCreatedSince(getDateStart(getDateKey(new Date()))),
        1,
      );
      const face = await prisma.word.findFirst({
        where: { userId, wordKey: "face" },
        select: { translation: true, example: true, source: true },
      });
      assert.deepEqual(face, {
        translation: "rosto",
        example: "Wash your face every morning.",
        source: "game",
      });
      assert.equal(
        (await prisma.word.findFirst({ where: { userId, wordKey: "hand" } }))
          ?.translation,
        "mão (minha)",
      );
      assert.equal(body.correctWords, 6);
      assert.deepEqual(
        body.levels.map((level) => [
          level.level,
          level.size,
          level.bestStars,
          level.unlocked,
        ]),
        [
          [1, 6, 3, true],
          [2, 6, 0, true],
          [3, 6, 0, false],
          [4, 6, 0, false],
          [5, 6, 0, false],
        ],
      );

      // Parallel submissions of the same improvement reward once; level 2 brings 6 new words.
      await Promise.all([
        submitGameLevel(userId, "body", 2, answersFor(2)),
        submitGameLevel(userId, "body", 2, answersFor(2)),
      ]);
      assert.equal((await progress.getTotals()).xp, 24 + 6 * 4);
      assert.equal((await getGamesStatus(userId)).correctWords, 12);
      assert.equal(await words.getCount(), 12);

      await prisma.user.delete({ where: { id: userId } });
      assert.equal(
        await prisma.gameLevelProgress.count({ where: { userId } }),
        0,
      );
      assert.equal(await prisma.gameWordHit.count({ where: { userId } }), 0);
    } finally {
      globals.prisma = previous;
      await prisma.$disconnect();
      if (schemaCreated) await sql.query(`DROP SCHEMA "${schema}" CASCADE`);
      await sql.end();
    }
  },
);
