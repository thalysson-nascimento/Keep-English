import { getSessionFromHeaders } from "@/core/auth/session";
import { createPrismaDailyGoalsRepository } from "@/features/home/infrastructure/prisma-daily-goals-repository";
import { getHomeData } from "@/features/home/application/get-home-data";
import { getHomeTestAccess } from "@/features/tests/infrastructure/home-test-access";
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
  const now = new Date();
  const wordsRepository = createPrismaWordsRepository(userId);
  const goalsRepository = createPrismaDailyGoalsRepository(userId);
  const [home, testAccess] = await Promise.all([
    getHomeData(wordsRepository, goalsRepository, now),
    getHomeTestAccess(userId, now),
  ]);

  return Response.json({
    ...home,
    ...testAccess,
    now: now.getTime(),
  });
}
