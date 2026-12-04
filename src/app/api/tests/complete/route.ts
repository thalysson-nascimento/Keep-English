import { z } from "zod";
import { getSessionFromHeaders } from "@/core/auth/session";
import { getUserEntitlements } from "@/features/billing/infrastructure/billing-service";
import { maxVocabularyTestQuestionCount } from "@/features/tests/domain/vocabulary-test";
import { createPrismaStudyExamRepository } from "@/features/tests/infrastructure/prisma-study-exam-repository";

const answersSchema = z
  .array(
    z.object({
      wordId: z.string().cuid(),
      answer: z.string().trim().min(1).max(100),
    }),
  )
  .min(1)
  .max(maxVocabularyTestQuestionCount);
const submissionSchema = z.object({
  sessionId: z.string().uuid(),
  answers: answersSchema,
});

export async function POST(request: Request) {
  const session = await getSessionFromHeaders(request.headers);

  if (!session) {
    return Response.json(
      { error: "Autenticação necessária." },
      { status: 401 },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ status: "invalid" }, { status: 400 });
  }

  const parsedBody = submissionSchema.safeParse(body);

  if (!parsedBody.success) {
    return Response.json({ status: "invalid" }, { status: 400 });
  }

  const userId = session.user.id;
  const entitlements = await getUserEntitlements(userId);
  const result = await createPrismaStudyExamRepository(userId).complete(
    parsedBody.data.sessionId,
    parsedBody.data.answers,
    new Date(),
    entitlements.unlimitedTests,
  );

  if (result.status !== "completed") {
    return Response.json(result, {
      status: result.status === "invalid" ? 400 : 409,
    });
  }

  return Response.json(result);
}
