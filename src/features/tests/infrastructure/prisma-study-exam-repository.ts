import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { getPrismaClient } from "@/core/database/prisma";
import { lockStudyAccount } from "@/features/gamification/infrastructure/study-transactions";
import {
  getExamReward,
  getRewardImprovement,
  getTestStars,
} from "@/features/gamification/domain/study-rewards";
import { getDateKey, getDateStart } from "@/features/home/domain/home-date";
import { gradeExam } from "../domain/grade-exam";
import {
  createVocabularyQuestions,
  getVocabularyTestQuestionCount,
  testCooldownMilliseconds,
} from "../domain/vocabulary-test";
import type {
  ExamCompletion,
  StudyExamRepository,
} from "../application/study-exam-repository";

const questionsSchema = z
  .array(
    z.object({
      id: z.string(),
      word: z.string(),
      translation: z.string(),
      options: z.array(z.string()).nullable(),
    }),
  )
  .min(1)
  .max(20);
const transactionOptions = { maxWait: 30000, timeout: 20000 };

async function findCooldown(
  transaction: Prisma.TransactionClient,
  userId: string,
  now: Date,
  unlimited: boolean,
) {
  const latest = await transaction.vocabularyTest.findFirst({
    where: { userId },
    orderBy: [{ completedAt: "desc" }, { id: "desc" }],
    select: { id: true, examId: true, completedAt: true },
  });
  if (
    !latest ||
    unlimited ||
    latest.completedAt.getTime() + testCooldownMilliseconds <= now.getTime()
  )
    return { latest, rewardId: null, locked: false };
  const reward = await transaction.rewardedTestAccess.findFirst({
    where: {
      userId,
      forTestAt: latest.completedAt,
      verifiedAt: { not: null },
      consumedAt: null,
      expiresAt: { gt: now },
    },
    select: { id: true },
  });
  return { latest, rewardId: reward?.id ?? null, locked: !reward };
}

function completionResult(
  test: {
    score: number;
    total: number;
    stars: number | null;
    earnedXp: number | null;
    completedAt: Date;
  },
  exam: {
    id: string;
    goal: number;
    bestStars: number;
    rewardedXp: number;
    attemptCount: number;
  },
): ExamCompletion {
  return {
    status: "completed",
    examId: exam.id,
    score: test.score,
    total: test.total,
    goal: exam.goal,
    stars: test.stars ?? 0,
    bestStars: exam.bestStars,
    earnedStars: 0,
    earnedXp: test.earnedXp ?? 0,
    rewardedXp: exam.rewardedXp,
    maxXp: getExamReward(exam.goal, 3),
    attempts: exam.attemptCount,
    completedAt: test.completedAt.getTime(),
  };
}

// Word ids of the user's latest test, so the next draw can skip them.
async function findPreviousQuestionIds(
  transaction: Prisma.TransactionClient,
  userId: string,
): Promise<string[]> {
  const previous = await transaction.studyTestSession.findFirst({
    where: { exam: { userId } },
    orderBy: { createdAt: "desc" },
    select: { questions: true, exam: { select: { questions: true } } },
  });
  const parsed = questionsSchema.safeParse(
    previous?.questions ?? previous?.exam.questions,
  );
  return parsed.success ? parsed.data.map((question) => question.id) : [];
}

export function createPrismaStudyExamRepository(
  userId: string,
): StudyExamRepository {
  const prisma = getPrismaClient();
  return {
    async open(data, retryExamId) {
      return prisma.$transaction(async (transaction) => {
        await lockStudyAccount(transaction, userId);
        const now = new Date(data.now);
        const access = await findCooldown(
          transaction,
          userId,
          now,
          data.unlimitedTests,
        );
        if (access.locked) return null;
        const dateKey = getDateKey(now);
        const recentExamId =
          access.latest?.examId &&
          access.latest.completedAt.getTime() + testCooldownMilliseconds >
            now.getTime()
            ? access.latest.examId
            : undefined;
        const reuseId = retryExamId ?? recentExamId;
        const previousIds = await findPreviousQuestionIds(transaction, userId);
        const goal = data.goal ?? 5;
        let exam = reuseId
          ? await transaction.studyExam.findFirst({
              where: { id: reuseId, userId },
            })
          : null;
        if (reuseId && !exam) return null;
        // A goal completed after this exam was made sets a new word count.
        if (exam && exam.goal !== goal) exam = null;
        if (!exam) {
          const cycleKey = `${dateKey}:${access.latest?.id ?? "initial"}:${goal}`;
          const questions = createVocabularyQuestions(
            data.words,
            getVocabularyTestQuestionCount(
              goal,
              data.words.length,
              data.unlimitedTests,
            ),
            previousIds,
          );
          if (!questions.length) return null;
          exam = await transaction.studyExam.upsert({
            where: { userId_cycleKey: { userId, cycleKey } },
            create: {
              userId,
              dateKey,
              cycleKey,
              goal,
              questions: questions.map((question) => ({ ...question })),
            },
            update: {},
          });
        }
        const afterTestId = access.latest?.id ?? "initial";
        const pendingSession = await transaction.studyTestSession.findUnique({
          where: { examId_afterTestId: { examId: exam.id, afterTestId } },
          select: { id: true, questions: true },
        });
        if (pendingSession) {
          return {
            sessionId: pendingSession.id,
            examId: exam.id,
            goal: exam.goal,
            questions: questionsSchema.parse(
              pendingSession.questions ?? exam.questions,
            ),
          };
        }
        const questions =
          exam.attemptCount === 0
            ? questionsSchema.parse(exam.questions)
            : createVocabularyQuestions(
                data.words,
                getVocabularyTestQuestionCount(
                  exam.goal,
                  data.words.length,
                  data.unlimitedTests,
                ),
                previousIds,
              );
        if (!questions.length) return null;
        const session = await transaction.studyTestSession.create({
          data: {
            examId: exam.id,
            afterTestId,
            questions: questions.map((question) => ({ ...question })),
          },
          select: { id: true },
        });
        return {
          sessionId: session.id,
          examId: exam.id,
          goal: exam.goal,
          questions,
        };
      }, transactionOptions);
    },
    async complete(sessionId, answers, now, unlimitedTests) {
      return prisma.$transaction(async (transaction) => {
        await lockStudyAccount(transaction, userId);
        const session = await transaction.studyTestSession.findFirst({
          where: { id: sessionId, exam: { userId } },
          include: { exam: true, result: true },
        });
        if (!session) return { status: "invalid" };
        if (session.result) {
          const reward = await transaction.studyReward.findUnique({
            where: { key: `exam-attempt:${sessionId}` },
            select: { stars: true },
          });
          return {
            ...completionResult(session.result, session.exam),
            earnedStars: reward?.stars ?? 0,
          };
        }
        const access = await findCooldown(
          transaction,
          userId,
          now,
          unlimitedTests,
        );
        if (access.locked) return { status: "cooldown" };
        if (session.afterTestId !== (access.latest?.id ?? "initial"))
          return { status: "invalid" };
        const wordCount = await transaction.word.count({ where: { userId } });
        if (wordCount === 0) return { status: "words" };
        if (!unlimitedTests) {
          const today = getDateKey(now);
          const completion = await transaction.dailyGoalCompletion.findFirst({
            where: { userId, dateKey: today },
            orderBy: { completedAt: "desc" },
            select: { goal: true },
          });
          const todayWords = await transaction.word.count({
            where: {
              userId,
              source: null,
              createdAt: { gte: getDateStart(today) },
            },
          });
          if (!completion || todayWords < completion.goal)
            return { status: "goal" };
        }
        const questions = questionsSchema.parse(
          session.questions ?? session.exam.questions,
        );
        const score = gradeExam(questions, answers);
        if (score === null) return { status: "invalid" };
        const stars = getTestStars(score, questions.length);
        const improvement = getRewardImprovement(
          session.exam.goal,
          stars,
          session.exam.bestStars,
        );
        if (access.rewardId)
          await transaction.rewardedTestAccess.update({
            where: { id: access.rewardId },
            data: { consumedAt: now },
          });
        const test = await transaction.vocabularyTest.create({
          data: {
            userId,
            examId: session.exam.id,
            sessionId,
            score,
            total: questions.length,
            stars,
            earnedXp: improvement.earnedXp,
            completedAt: now,
          },
        });
        const exam = await transaction.studyExam.update({
          where: { id: session.exam.id },
          data: {
            bestStars: improvement.bestStars,
            rewardedXp: improvement.rewardedXp,
            attemptCount: { increment: 1 },
          },
        });
        await transaction.studyReward.create({
          data: {
            userId,
            key: `exam-attempt:${sessionId}`,
            sourceId: exam.id,
            kind:
              exam.attemptCount === 1
                ? "EXAM_COMPLETED"
                : "EXAM_RESULT_IMPROVED",
            xp: improvement.earnedXp,
            stars: improvement.earnedStars,
            perfectTests: improvement.perfectTests,
            createdAt: now,
          },
        });
        return {
          ...completionResult(test, exam),
          earnedStars: improvement.earnedStars,
        };
      }, transactionOptions);
    },
  };
}
