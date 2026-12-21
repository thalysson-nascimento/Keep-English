import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  getDateKey,
  getDateStart,
  shiftDateKey,
} from "../src/features/home/domain/home-date";
import { studySyncRequestSchema } from "../src/features/study-sync/application/study-sync.schema";
import {
  applyStudySync,
  getStudySnapshot,
} from "../src/features/study-sync/infrastructure/prisma-study-sync";

async function withIsolatedDatabase(
  run: (
    prisma: PrismaClient,
    createUser: () => Promise<string>,
  ) => Promise<void>,
) {
  const connectionString =
    process.env.DATABASE_URL ?? process.env.DATABASE_URL_POOLED;
  assert.ok(connectionString);
  const schema = `keep_english_sync_${randomUUID().replaceAll("-", "")}`;
  assert.match(schema, /^keep_english_sync_[a-f0-9]{32}$/);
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
    for (const name of migrations) {
      const migration = await readFile(
        `prisma/migrations/${name}/migration.sql`,
        "utf8",
      );
      await sql.query(
        migration.replace('CREATE SCHEMA IF NOT EXISTS "public";', ""),
      );
    }
    globals.prisma = prisma;
    await run(prisma, async () => {
      const id = randomUUID();
      await prisma.user.create({
        data: {
          id,
          name: "Isolated sync fixture",
          email: `${id}@example.com`,
        },
      });
      return id;
    });
  } finally {
    globals.prisma = previous;
    await prisma.$disconnect();
    if (schemaCreated) await sql.query(`DROP SCHEMA "${schema}" CASCADE`);
    await sql.end();
  }
}

const now = new Date();
const today = getDateKey(now);

function createDay(dateKey: string, goals: number[], words: string[]) {
  const start = getDateStart(dateKey).getTime();
  return {
    dateKey,
    goals,
    words: words.map((word, index) => ({
      word,
      translation: `t ${word}`,
      example: null,
      createdAt: start + index + 1,
    })),
  };
}

function createRequest(
  days: ReturnType<typeof createDay>[],
  deletedWords: string[] = [],
) {
  return studySyncRequestSchema.parse({
    accountId: null,
    wordsVersion: null,
    deletedWords,
    days,
  });
}

test(
  "offline goals are saved once, on their own day, with the usual reward",
  { timeout: 300000 },
  () =>
    withIsolatedDatabase(async (prisma, createUser) => {
      const owner = await createUser();
      const other = await createUser();
      const yesterday = shiftDateKey(today, -1);
      const request = createRequest([
        createDay(today, [3, 5], ["a", "b", "c", "d", "e"]),
        createDay(yesterday, [3], ["f", "g", "h"]),
      ]);

      // The same request again, also at the same time, as after a lost answer.
      await Promise.all([
        applyStudySync(owner, request, now),
        applyStudySync(owner, request, now),
      ]);
      await applyStudySync(owner, request, now);

      const snapshot = await getStudySnapshot(owner, null, now);
      assert.equal(snapshot.words?.length, 8);
      assert.equal(snapshot.progress.xp, 12);
      assert.deepEqual(
        snapshot.completions
          .map(({ goal, xp }) => [goal, xp])
          .sort(([a], [b]) => a - b),
        [
          [3, 6],
          [5, 0],
        ],
      );
      assert.equal(
        await prisma.dailyGoalCompletion.count({ where: { userId: owner } }),
        3,
      );
      assert.equal(
        snapshot.goals.find(({ dateKey }) => dateKey === today)?.goal,
        5,
      );
      assert.equal(
        (await getStudySnapshot(owner, snapshot.wordsVersion, now)).words,
        null,
      );
      assert.equal((await getStudySnapshot(other, null, now)).words?.length, 0);

      // Deleting reaches only this account and never takes XP back.
      await applyStudySync(other, createRequest([], ["a"]), now);
      await applyStudySync(owner, createRequest([], ["b"]), now);
      const afterDeletion = await getStudySnapshot(owner, null, now);
      assert.equal(afterDeletion.words?.length, 7);
      assert.equal(afterDeletion.progress.xp, 12);
    }),
);

test(
  "a goal without its words or too old does not pay",
  { timeout: 300000 },
  () =>
    withIsolatedDatabase(async (_prisma, createUser) => {
      const owner = await createUser();
      await applyStudySync(
        owner,
        createRequest([
          createDay(today, [5], ["a", "b", "c"]),
          createDay(shiftDateKey(today, -31), [3], ["d", "e", "f"]),
        ]),
        now,
      );
      const snapshot = await getStudySnapshot(owner, null, now);
      assert.equal(snapshot.words?.length, 6);
      assert.equal(snapshot.progress.xp, 0);
      assert.equal(snapshot.completions.length, 0);
    }),
);
