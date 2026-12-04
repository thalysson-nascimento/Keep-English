import { getSessionFromHeaders } from "@/core/auth/session";
import { getUserEntitlements } from "@/features/billing/infrastructure/billing-service";
import { createPrismaDailyGoalsRepository } from "@/features/home/infrastructure/prisma-daily-goals-repository";
import { getTestAccessData } from "@/features/tests/application/get-test-access-data";
import {
  createVocabularyQuestions,
  getVocabularyTestQuestionCount,
} from "@/features/tests/domain/vocabulary-test";
import { createPrismaTestsRepository } from "@/features/tests/infrastructure/prisma-tests-repository";
import { createPrismaWordsRepository } from "@/features/words/infrastructure/prisma-words-repository";
import { createPrismaStudyExamRepository } from "@/features/tests/infrastructure/prisma-study-exam-repository";
import { getTestLockReason } from "@/features/tests/domain/vocabulary-test";
import { z } from "zod";

export async function GET(request: Request) {
  const session = await getSessionFromHeaders(request.headers);

  if (!session) {
    return Response.json(
      { error: "Autenticação necessária." },
      { status: 401 },
    );
  }

  const userId = session.user.id;
  const retry = z
    .string()
    .cuid()
    .optional()
    .safeParse(new URL(request.url).searchParams.get("retry") ?? undefined);
  if (!retry.success)
    return Response.json({ error: "Prova inválida." }, { status: 400 });
  const entitlements = await getUserEntitlements(userId);
  const data = await getTestAccessData(
    createPrismaWordsRepository(userId),
    createPrismaDailyGoalsRepository(userId),
    createPrismaTestsRepository(userId),
    new Date(),
    entitlements.unlimitedTests,
  );

  const questions = createVocabularyQuestions(
    data.words,
    getVocabularyTestQuestionCount(
      data.goal,
      data.words.length,
      data.unlimitedTests,
    ),
  );
  if (getTestLockReason({ ...data, wordCount: data.words.length }, data.now)) {
    return Response.json({
      ...data,
      sessionId: null,
      examId: null,
      questions: [],
    });
  }
  const exam = await createPrismaStudyExamRepository(userId).open(
    data,
    questions,
    retry.data,
  );
  if (!exam)
    return Response.json({ error: "Prova indisponível." }, { status: 409 });
  return Response.json({ ...data, ...exam });
}
