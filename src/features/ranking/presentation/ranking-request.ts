import "server-only";

import { getSessionFromHeaders } from "@/core/auth/session";
import { getWeeklyRanking } from "@/features/ranking/application/weekly-ranking";
import { createPrismaRankingRepository } from "@/features/ranking/infrastructure/prisma-ranking-repository";
import { z } from "zod";

export async function getRankingForRequest(request: Request) {
  const session = await getSessionFromHeaders(request.headers);

  if (!session) {
    return null;
  }

  const mode = z
    .enum(["xp", "stars", "weekly"])
    .catch("xp")
    .parse(new URL(request.url).searchParams.get("mode") ?? "xp");
  return getWeeklyRanking(
    createPrismaRankingRepository(),
    session.user.id,
    new Date(),
    mode,
  );
}
