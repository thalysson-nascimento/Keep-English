import { getSessionFromHeaders } from "@/core/auth/session";
import { getGamesStatus } from "@/features/games/infrastructure/prisma-games-repository";

export async function GET(request: Request) {
  const session = await getSessionFromHeaders(request.headers);
  if (!session)
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  return Response.json(await getGamesStatus(session.user.id), {
    headers: { "Cache-Control": "no-store" },
  });
}
