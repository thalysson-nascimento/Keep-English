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

export async function GET(request: Request) {
  const session = await getSessionFromHeaders(request.headers);

  if (!session) {
    return Response.json(
      { error: "Autenticação necessária." },
      { status: 401 },
    );
  }

  const userId = session.user.id;
  const entitlements = await getUserEntitlements(userId);
  const data = await getTestAccessData(
    createPrismaWordsRepository(userId),
    createPrismaDailyGoalsRepository(userId),
    createPrismaTestsRepository(userId),
    new Date(),
    entitlements.unlimitedTests,
  );

  return Response.json({
    ...data,
    questions: createVocabularyQuestions(
      data.words,
      getVocabularyTestQuestionCount(
        data.goal,
        data.words.length,
        data.unlimitedTests,
      ),
    ),
  });
}
