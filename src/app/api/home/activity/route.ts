import { getSessionFromHeaders } from "@/core/auth/session";
import { getHomeActivityData } from "@/features/home/application/get-home-activity";
import { activityMonthSchema } from "@/features/home/application/home-activity.schema";
import { getDateKey } from "@/features/home/domain/home-date";
import { createPrismaWordsRepository } from "@/features/words/infrastructure/prisma-words-repository";

export async function GET(request: Request) {
  const session = await getSessionFromHeaders(request.headers);
  if (!session)
    return Response.json(
      { error: "Autenticação necessária." },
      { status: 401 },
    );

  const now = new Date();
  const month = activityMonthSchema.safeParse(
    new URL(request.url).searchParams.get("month") ??
      getDateKey(now).slice(0, 7),
  );
  if (!month.success)
    return Response.json({ error: "Mês inválido." }, { status: 400 });

  const data = await getHomeActivityData(
    createPrismaWordsRepository(session.user.id),
    month.data,
    now,
  );
  return Response.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
