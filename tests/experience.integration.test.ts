import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import pg from "pg";
import { Prisma, PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  getHomeData,
  getHomeHeaderData,
} from "../src/features/home/application/get-home-data";
import {
  getDateKey,
  getDateStart,
  shiftDateKey,
} from "../src/features/home/domain/home-date";
import { createPrismaDailyGoalsRepository } from "../src/features/home/infrastructure/prisma-daily-goals-repository";
import { createPrismaProgressRepository } from "../src/features/gamification/infrastructure/prisma-progress-repository";
import { getWeeklyRanking } from "../src/features/ranking/application/weekly-ranking";
import { createPrismaRankingRepository } from "../src/features/ranking/infrastructure/prisma-ranking-repository";
import { createPrismaTestsRepository } from "../src/features/tests/infrastructure/prisma-tests-repository";
import { createPrismaStudyExamRepository } from "../src/features/tests/infrastructure/prisma-study-exam-repository";
import { getTestAccessData } from "../src/features/tests/application/get-test-access-data";
import { getTestsOverviewData } from "../src/features/tests/application/get-tests-overview";
import { getHomeActivityData } from "../src/features/home/application/get-home-activity";
import { DailyGoalRequiredError } from "../src/features/words/application/words-repository";
import { createPrismaWordsRepository } from "../src/features/words/infrastructure/prisma-words-repository";

test(
  "migration, daily rewards, exam retries, concurrent submissions and rankings share one balance",
  { timeout: 300000 },
  async (testContext) => {
    const connectionString =
      process.env.DATABASE_URL ?? process.env.DATABASE_URL_POOLED;
    assert.ok(connectionString);
    const schema = `keep_english_rewards_${randomUUID().replaceAll("-", "")}`;
    assert.match(schema, /^keep_english_rewards_[a-f0-9]{32}$/);
    const sql = new pg.Client({ connectionString });
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString, max: 4 }, { schema }),
    });
    const globals = globalThis as typeof globalThis & { prisma?: PrismaClient };
    const previous = globals.prisma;
    const owner = randomUUID();
    const other = randomUUID();
    const legacy = randomUUID();
    let schemaCreated = false;
    try {
      await sql.connect();
      await sql.query(`CREATE SCHEMA "${schema}"`);
      schemaCreated = true;
      await sql.query(`SET search_path TO "${schema}"`);
      for (const name of [
        "20261112000000_postgresql_initial",
        "20261115000000_rewarded_test_access",
        "20261130000100_google_play_subscriptions",
      ]) {
        const migration = await readFile(
          `prisma/migrations/${name}/migration.sql`,
          "utf8",
        );
        await sql.query(
          migration.replace('CREATE SCHEMA IF NOT EXISTS "public";', ""),
        );
      }
      globals.prisma = prisma;
      await prisma.user.createMany({
        data: [owner, other, legacy].map((id) => ({
          id,
          name: "Isolated reward fixture",
          email: `${id}@example.com`,
        })),
      });
      const old = new Date("2026-01-01T12:00:00Z");
      await prisma.word.createMany({
        data: Array.from({ length: 6 }, (_, i) => ({
          userId: legacy,
          word: `legacy${i}`,
          wordKey: `legacy${i}`,
          translation: `old${i}`,
          translationKey: `old${i}`,
          createdAt: old,
        })),
      });
      const legacyTest = await prisma.vocabularyTest.create({
        data: { userId: legacy, score: 4, total: 5, completedAt: old },
        select: { id: true },
      });
      await prisma.dailyGoalCompletion.create({
        data: {
          userId: legacy,
          dateKey: "2026-01-01",
          goal: 5,
          xp: 25,
          completedAt: old,
        },
      });
      await sql.query(
        await readFile(
          "prisma/migrations/20261203000000_study_rewards_and_stars/migration.sql",
          "utf8",
        ),
      );
      const legacyQuestions = (
        await prisma.word.findMany({
          where: { userId: legacy },
          take: 2,
          select: { id: true, word: true, translation: true },
        })
      ).map((word) => ({ ...word, options: null }));
      const legacyExam = await prisma.studyExam.create({
        data: {
          userId: legacy,
          dateKey: "2026-01-01",
          cycleKey: "legacy-active",
          goal: 5,
          questions: legacyQuestions,
        },
      });
      const legacySession = await prisma.studyTestSession.create({
        data: { examId: legacyExam.id, afterTestId: legacyTest.id },
        select: { id: true },
      });
      await sql.query(
        await readFile(
          "prisma/migrations/20261205000000_attempt_question_snapshots/migration.sql",
          "utf8",
        ),
      );
      for (const name of [
        "20261206000000_referrals",
        "20261209000000_games",
        "20261209100000_game_words",
      ])
        await sql.query(
          await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
        );
      assert.deepEqual(
        (
          await prisma.studyTestSession.findUniqueOrThrow({
            where: { id: legacySession.id },
          })
        ).questions,
        legacyQuestions,
      );
      // A session created by the old deployment during rollout can still have no per-attempt snapshot.
      await prisma.studyTestSession.update({
        where: { id: legacySession.id },
        data: { questions: Prisma.DbNull },
      });
      const legacyData = await getTestAccessData(
        createPrismaWordsRepository(legacy),
        createPrismaDailyGoalsRepository(legacy),
        createPrismaTestsRepository(legacy),
        new Date(),
        true,
      );
      const resumedLegacy = await createPrismaStudyExamRepository(legacy).open(
        legacyData,
        legacyExam.id,
      );
      assert.equal(resumedLegacy?.sessionId, legacySession.id);
      assert.deepEqual(resumedLegacy?.questions, legacyQuestions);
      assert.deepEqual(
        await createPrismaProgressRepository(legacy).getTotals(),
        { xp: 80, stars: 0, perfectTests: 0 },
      );
      assert.equal(
        await prisma.vocabularyTest.count({ where: { userId: legacy } }),
        1,
      );

      const today = getDateKey(new Date());
      let now = new Date(`${today}T12:00:00Z`);
      const words = createPrismaWordsRepository(owner);
      const goals = createPrismaDailyGoalsRepository(owner);
      const tests = createPrismaTestsRepository(owner);
      const exams = createPrismaStudyExamRepository(owner);
      const progress = createPrismaProgressRepository(owner);
      await prisma.dailyGoal.create({
        data: { userId: owner, dateKey: shiftDateKey(today, -1), goal: 20 },
      });
      assert.equal(await goals.findToday(today), null);
      const homeBeforeGoal = await getHomeData(words, goals, now);
      assert.equal(homeBeforeGoal.goalActive, false);
      await assert.rejects(
        words.create(
          {
            word: "blocked",
            wordKey: "blocked",
            translation: "bloqueada",
            translationKey: "bloqueada",
            example: null,
          },
          { dateKey: today },
        ),
        DailyGoalRequiredError,
      );
      assert.equal(await words.getCount(), 0);
      await goals.save(today, 20);
      await goals.save(today, 20);
      assert.equal((await goals.findToday(today))?.goal, 20);
      assert.equal(await goals.findToday(shiftDateKey(today, 1)), null);
      await prisma.word.createMany({
        data: Array.from({ length: 19 }, (_, i) => ({
          userId: owner,
          word: `word${i}`,
          wordKey: `word${i}`,
          translation: `palavra${i}`,
          translationKey: `palavra${i}`,
        })),
      });
      assert.equal((await progress.getTotals()).xp, 0);
      const context = {
        dateKey: today,
        dayStart: getDateStart(today),
        goal: 3,
        xp: 99999,
      };
      // Incorrect caller values cannot determine the actual goal or its reward.
      await prisma.dailyGoal.delete({
        where: { userId_dateKey: { userId: owner, dateKey: today } },
      });
      await assert.rejects(
        words.create(
          {
            word: "stale",
            wordKey: "stale",
            translation: "desatualizada",
            translationKey: "desatualizada",
            example: null,
          },
          context,
        ),
        DailyGoalRequiredError,
      );
      assert.equal(await words.getCount(), 19);
      await goals.save(today, 20);
      const added = await words.create(
        {
          word: "last",
          wordKey: "last",
          translation: "última",
          translationKey: "ultima",
          example: null,
        },
        context,
      );
      assert.ok(added);
      assert.deepEqual(await progress.getTotals(), {
        xp: 40,
        stars: 0,
        perfectTests: 0,
      });
      // Old deployments could reward today's carried goal without an exact-date goal row.
      await prisma.dailyGoal.delete({
        where: { userId_dateKey: { userId: owner, dateKey: today } },
      });
      assert.equal((await goals.findToday(today))?.goal, 20);
      const completedHome = await getHomeData(words, goals, now);
      assert.equal(completedHome.goalActive, true);
      assert.equal(completedHome.goalReached, true);
      assert.equal(completedHome.goal, 20);
      assert.equal(completedHome.dailyRewardXp, 40);
      await goals.save(today, 20);
      assert.equal(await goals.findToday(shiftDateKey(today, 1)), null);
      await goals.save(today, 3);
      assert.equal((await goals.findToday(today))?.goal, 20);
      assert.equal((await goals.findToday(shiftDateKey(today, 1)))?.goal, 3);
      const newWord = (key: string) => ({
        word: key,
        wordKey: key,
        translation: key,
        translationKey: key,
        example: null,
      });
      // A reached goal blocks new words until a bigger goal is enabled for today.
      await assert.rejects(
        words.create(newWord("blocked-after-goal"), context),
        DailyGoalRequiredError,
      );
      await words.delete(added.id);
      assert.equal((await progress.getTotals()).xp, 40);
      const refill = await Promise.allSettled([
        words.create(
          {
            word: "last",
            wordKey: "last",
            translation: "última",
            translationKey: "ultima",
            example: null,
          },
          context,
        ),
        words.create(
          {
            word: "extra",
            wordKey: "extra",
            translation: "extra",
            translationKey: "extra",
            example: null,
          },
          context,
        ),
      ]);
      assert.equal(
        refill.filter((result) => result.status === "fulfilled").length,
        1,
      );
      assert.equal(await words.getCount(), 20);
      // Fixture only: the exam checks below expect both words saved.
      await prisma.word.createMany({
        data: ["last", "extra"].map((key) => ({
          userId: owner,
          ...newWord(key),
        })),
        skipDuplicates: true,
      });
      assert.equal((await progress.getTotals()).xp, 40);
      assert.equal(
        await prisma.studyReward.count({
          where: { userId: owner, kind: "DAILY_GOAL_COMPLETED" },
        }),
        1,
      );
      const learner = randomUUID();
      await prisma.user.create({
        data: {
          id: learner,
          name: "Isolated reward fixture",
          email: `${learner}@example.com`,
        },
      });
      const learnerWords = createPrismaWordsRepository(learner);
      const learnerGoals = createPrismaDailyGoalsRepository(learner);
      await learnerGoals.save(today, 3);
      for (const key of ["one", "two", "three"]) {
        assert.ok(await learnerWords.create(newWord(key), { dateKey: today }));
      }
      await assert.rejects(
        learnerWords.create(newWord("four"), { dateKey: today }),
        DailyGoalRequiredError,
      );
      await learnerGoals.save(today, 5);
      assert.equal((await learnerGoals.findToday(today))?.goal, 5);
      assert.equal(await learnerGoals.findToday(shiftDateKey(today, 1)), null);
      assert.ok(await learnerWords.create(newWord("four"), { dateKey: today }));

      async function open(retry?: string, premium = false) {
        const data = await getTestAccessData(words, goals, tests, now, premium);
        const session = await exams.open(data, retry);
        assert.ok(session);
        return session;
      }
      async function grantAd() {
        const last = await tests.findLatestCompletion();
        assert.ok(last);
        await prisma.rewardedTestAccess.create({
          data: {
            userId: owner,
            forTestAt: last,
            verifiedAt: now,
            expiresAt: new Date(now.getTime() + 7200000),
          },
        });
      }
      function answers(
        session: Awaited<ReturnType<typeof open>>,
        score: number,
      ) {
        return session.questions.map((question, i) => ({
          wordId: question.id,
          answer: i < score ? question.word : "incorrect answer",
        }));
      }
      const olderWord = await prisma.word.update({
        where: { userId_wordKey: { userId: owner, wordKey: "extra" } },
        data: { createdAt: old },
      });
      const random = testContext.mock.method(Math, "random", () => 0.999999);
      const first = await open();
      assert.ok(
        first.questions.every((question) => question.id !== olderWord.id),
      );
      const resumed = await open();
      assert.equal(first.sessionId, resumed.sessionId);
      assert.deepEqual(first.questions, resumed.questions);
      assert.deepEqual(
        await createPrismaStudyExamRepository(other).complete(
          first.sessionId,
          answers(first, 20),
          now,
          true,
        ),
        { status: "invalid" },
      );
      assert.deepEqual(
        await exams.complete(
          first.sessionId,
          answers(first, 20).map((answer) => ({
            ...answer,
            wordId: first.questions[0].id,
          })),
          now,
          false,
        ),
        { status: "invalid" },
      );
      const [one, replay] = await Promise.all([
        exams.complete(first.sessionId, answers(first, 15), now, false),
        exams.complete(first.sessionId, answers(first, 15), now, false),
      ]);
      assert.equal(one.status, "completed");
      assert.deepEqual(one, replay);
      if (one.status !== "completed") throw new Error("Missing result");
      assert.deepEqual(
        { stars: one.stars, earnedXp: one.earnedXp, maxXp: one.maxXp },
        { stars: 1, earnedXp: 40, maxXp: 80 },
      );
      assert.equal(
        await prisma.vocabularyTest.count({ where: { userId: owner } }),
        1,
      );
      assert.equal(
        await exams.open(await getTestAccessData(words, goals, tests, now)),
        null,
      );

      random.mock.mockImplementation(() => 0);
      for (const [score, expectedXp, expectedBest] of [
        [10, 0, 1],
        [15, 0, 1],
        [18, 20, 2],
        [20, 20, 3],
        [20, 0, 3],
      ]) {
        now = new Date(now.getTime() + 1000);
        await grantAd();
        const retry = await open(first.examId);
        assert.equal(retry.examId, first.examId);
        assert.ok(
          retry.questions.some((question) => question.id === olderWord.id),
        );
        assert.notDeepEqual(
          new Set(retry.questions.map((question) => question.id)),
          new Set(first.questions.map((question) => question.id)),
        );
        assert.deepEqual(
          (
            await prisma.studyTestSession.findUniqueOrThrow({
              where: { id: retry.sessionId },
            })
          ).questions,
          retry.questions,
        );
        if (score === 10) {
          random.mock.mockImplementation(() => 0.999999);
          const pending = await open(first.examId);
          assert.equal(pending.sessionId, retry.sessionId);
          assert.deepEqual(pending.questions, retry.questions);
          random.mock.mockImplementation(() => 0);
        }
        const result = await exams.complete(
          retry.sessionId,
          answers(retry, score),
          now,
          false,
        );
        assert.equal(result.status, "completed");
        if (result.status !== "completed")
          throw new Error("Missing retry result");
        assert.equal(result.earnedXp, expectedXp);
        assert.equal(result.bestStars, expectedBest);
        assert.equal(result.goal, 20);
      }
      assert.deepEqual(await progress.getTotals(), {
        xp: 120,
        stars: 3,
        perfectTests: 1,
      });
      const overview = await getTestsOverviewData(tests, words, goals, now);
      assert.equal(overview.records.length, 1);
      assert.deepEqual(
        {
          stars: overview.records[0].stars,
          xp: overview.records[0].xp,
          attempts: overview.records[0].attempts,
          score: overview.records[0].score,
        },
        { stars: 3, xp: 80, attempts: 6, score: 20 },
      );
      now = new Date(now.getTime() + 1800001);
      const next = await open();
      assert.notEqual(next.examId, first.examId);
      assert.equal(
        (await exams.complete(next.sessionId, answers(next, 20), now, false))
          .status,
        "completed",
      );
      assert.deepEqual(await progress.getTotals(), {
        xp: 200,
        stars: 6,
        perfectTests: 2,
      });
      assert.deepEqual(
        await createPrismaProgressRepository(other).getTotals(),
        { xp: 0, stars: 0, perfectTests: 0 },
      );
      const header = await getHomeHeaderData(words, progress, now);
      const ranking = await getWeeklyRanking(
        createPrismaRankingRepository(),
        owner,
        now,
      );
      assert.equal(header.xp, ranking.currentUser.total);
      assert.equal(header.stars, ranking.currentUser.stars);
      assert.equal(
        (
          await getWeeklyRanking(
            createPrismaRankingRepository(),
            legacy,
            now,
            "weekly",
          )
        ).currentUser.total,
        0,
      );
      assert.equal(
        (await getWeeklyRanking(createPrismaRankingRepository(), legacy, now))
          .currentUser.total,
        80,
      );
      assert.equal(
        (
          await getWeeklyRanking(
            createPrismaRankingRepository(),
            owner,
            now,
            "stars",
          )
        ).currentUser.total,
        6,
      );
      const tomorrow = shiftDateKey(today, 1);
      assert.equal((await goals.findToday(tomorrow))?.goal, 3);
      assert.equal(await goals.findToday(shiftDateKey(tomorrow, 1)), null);
      await assert.rejects(
        words.create(
          {
            word: "future",
            wordKey: "future",
            translation: "futura",
            translationKey: "futura",
            example: null,
          },
          { dateKey: tomorrow },
        ),
        DailyGoalRequiredError,
      );
      assert.equal(
        await prisma.studyReward.count({
          where: { key: `daily:${owner}:${tomorrow}` },
        }),
        0,
      );
      // Premium can keep practicing without a daily goal as its saved catalog grows.
      // History must compare percentages and keep score/total from the same best attempt.
      const paidWords = createPrismaWordsRepository(other);
      const paidGoals = createPrismaDailyGoalsRepository(other);
      const paidTests = createPrismaTestsRepository(other);
      const paidExams = createPrismaStudyExamRepository(other);
      await prisma.word.createMany({
        data: ["red", "blue"].map((word) => ({
          userId: other,
          word,
          wordKey: word,
          translation: word,
          translationKey: word,
          createdAt: old,
        })),
      });
      const paidData = await getTestAccessData(
        paidWords,
        paidGoals,
        paidTests,
        now,
        true,
      );
      assert.equal(paidData.goal, null);
      const paidFirst = await paidExams.open(paidData);
      assert.ok(paidFirst);
      assert.equal(paidFirst.questions.length, 2);
      assert.equal(
        (
          await paidExams.complete(
            paidFirst.sessionId,
            paidFirst.questions.map((question) => ({
              wordId: question.id,
              answer: question.word,
            })),
            now,
            true,
          )
        ).status,
        "completed",
      );
      await prisma.word.createMany({
        data: ["green", "yellow", "purple"].map((word) => ({
          userId: other,
          word,
          wordKey: word,
          translation: word,
          translationKey: word,
          createdAt: old,
        })),
      });
      const paidNow = new Date(now.getTime() + 1000);
      const paidRetry = await paidExams.open(
        await getTestAccessData(paidWords, paidGoals, paidTests, paidNow, true),
        paidFirst.examId,
      );
      assert.ok(paidRetry);
      assert.equal(paidRetry.questions.length, 5);
      const paidResult = await paidExams.complete(
        paidRetry.sessionId,
        paidRetry.questions.map((question, index) => ({
          wordId: question.id,
          answer: index < 4 ? question.word : "wrong",
        })),
        paidNow,
        true,
      );
      assert.equal(paidResult.status, "completed");
      if (paidResult.status !== "completed")
        throw new Error("Missing premium retry");
      assert.equal(paidResult.earnedXp, 0);
      const paidHistory = (
        await getTestsOverviewData(
          paidTests,
          paidWords,
          paidGoals,
          paidNow,
          true,
        )
      ).records;
      assert.equal(paidHistory.length, 1);
      assert.equal(paidHistory[0].score, 2);
      assert.equal(paidHistory[0].total, 2);
      assert.equal(paidHistory[0].stars, 3);
      const boundaryDates = [
        "2025-12-31T23:00:00Z",
        "2026-02-01T02:59:59Z",
        "2026-02-01T03:00:00Z",
      ];
      await prisma.word.createMany({
        data: boundaryDates.map((createdAt, index) => ({
          userId: legacy,
          word: `boundary${index}`,
          wordKey: `boundary${index}`,
          translation: `limite${index}`,
          translationKey: `limite${index}`,
          createdAt: new Date(createdAt),
        })),
      });
      const legacyWords = createPrismaWordsRepository(legacy);
      assert.deepEqual(
        (await getHomeActivityData(legacyWords, "2026-01", now)).activeDays,
        ["2026-01-01", "2026-01-31"],
      );
      assert.deepEqual(
        (await getHomeActivityData(legacyWords, "2026-02", now)).activeDays,
        ["2026-02-01"],
      );
      assert.deepEqual(
        (await getHomeActivityData(words, "2026-02", now)).activeDays,
        [],
      );
      // An exam opened for goal 3 must not cap the test once goal 5 is done.
      const raiser = randomUUID();
      await prisma.user.create({
        data: { id: raiser, name: "Raiser", email: `${raiser}@example.com` },
      });
      await prisma.word.createMany({
        data: Array.from({ length: 6 }, (_, index) => ({
          userId: raiser,
          word: `raise${index}`,
          wordKey: `raise${index}`,
          translation: `subir${index}`,
          translationKey: `subir${index}`,
          createdAt: old,
        })),
      });
      const raiserNow = new Date(`${today}T12:00:00Z`);
      const openRaiserExam = async () =>
        createPrismaStudyExamRepository(raiser).open(
          await getTestAccessData(
            createPrismaWordsRepository(raiser),
            createPrismaDailyGoalsRepository(raiser),
            createPrismaTestsRepository(raiser),
            raiserNow,
          ),
        );
      await prisma.dailyGoalCompletion.create({
        data: {
          userId: raiser,
          dateKey: today,
          goal: 3,
          xp: 15,
          completedAt: new Date(raiserNow.getTime() - 2000),
        },
      });
      assert.equal((await openRaiserExam())?.questions.length, 3);
      await prisma.dailyGoalCompletion.create({
        data: {
          userId: raiser,
          dateKey: today,
          goal: 5,
          xp: 25,
          completedAt: new Date(raiserNow.getTime() - 1000),
        },
      });
      const raisedExam = await openRaiserExam();
      assert.equal(raisedExam?.goal, 5);
      assert.equal(raisedExam?.questions.length, 5);
      await prisma.user.delete({ where: { id: raiser } });
      await prisma.user.delete({ where: { id: owner } });
      assert.equal(
        await prisma.studyReward.count({ where: { userId: owner } }),
        0,
      );
      assert.equal(
        await prisma.studyExam.count({ where: { userId: owner } }),
        0,
      );
      assert.equal(
        await prisma.studyTestSession.count({
          where: { exam: { userId: owner } },
        }),
        0,
      );
      assert.deepEqual(
        await createPrismaProgressRepository(legacy).getTotals(),
        { xp: 80, stars: 0, perfectTests: 0 },
      );
    } finally {
      globals.prisma = previous;
      await prisma.$disconnect();
      if (schemaCreated) {
        await sql.query("ROLLBACK");
        assert.match(schema, /^keep_english_rewards_[a-f0-9]{32}$/);
        await sql.query(`DROP SCHEMA "${schema}" CASCADE`);
      }
      await sql.end();
    }
  },
);
