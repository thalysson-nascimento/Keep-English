import { z } from "zod";
import { getSessionFromHeaders } from "@/core/auth/session";
import { gameSubmissionSchema } from "@/features/games/application/games-api.schema";
import { submitGameLevel } from "@/features/games/infrastructure/prisma-games-repository";

const paramsSchema = z.object({
  gameId: z.string().regex(/^[a-z]{2,20}$/),
  level: z.coerce.number().int().min(1).max(5),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ gameId: string; level: string }> },
) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "Invalid origin." }, { status: 403 });
  const session = await getSessionFromHeaders(request.headers);
  if (!session)
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  const params = paramsSchema.safeParse(await context.params);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid body." }, { status: 400 });
  }
  const submission = gameSubmissionSchema.safeParse(body);
  if (!params.success || !submission.success)
    return Response.json({ error: "Invalid answers." }, { status: 400 });
  const result = await submitGameLevel(
    session.user.id,
    params.data.gameId,
    params.data.level,
    submission.data.answers,
  );
  const status =
    result.status === "ok" ? 200 : result.status === "locked" ? 403 : 400;
  return Response.json(result, { status });
}
