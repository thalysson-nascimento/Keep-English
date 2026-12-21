import { getSessionFromHeaders } from "@/core/auth/session";
import { studySyncRequestSchema } from "@/features/study-sync/application/study-sync.schema";
import {
  applyStudySync,
  getStudySnapshot,
} from "@/features/study-sync/infrastructure/prisma-study-sync";

const clockToleranceMilliseconds = 5 * 60 * 1000;

/** Used by the Android app: receives the study done offline and answers with the account's current state. */
export async function POST(request: Request) {
  const session = await getSessionFromHeaders(request.headers);

  if (!session) {
    return Response.json(
      { error: "Autenticação necessária." },
      { status: 401 },
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const parsedBody = studySyncRequestSchema.safeParse(body);

  if (!parsedBody.success) {
    return Response.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const userId = session.user.id;
  const data = parsedBody.data;

  if (data.accountId !== null && data.accountId !== userId) {
    return Response.json({ status: "other-account" }, { status: 409 });
  }

  const now = new Date();
  const latest = now.getTime() + clockToleranceMilliseconds;
  const fromFuture = data.days.some((day) =>
    day.words.some((word) => word.createdAt > latest),
  );

  if (fromFuture) {
    return Response.json({ status: "device-clock" }, { status: 409 });
  }

  await applyStudySync(userId, data, now);

  return Response.json(await getStudySnapshot(userId, data.wordsVersion, now), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
