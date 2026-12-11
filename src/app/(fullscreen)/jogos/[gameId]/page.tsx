import { notFound } from "next/navigation";
import { findGame, games } from "@/features/games/domain/game-catalog";
import { GameLevels } from "@/features/games/presentation/game-levels";

export function generateStaticParams() {
  return games.map((game) => ({ gameId: game.id }));
}

export default async function GameLevelsPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  if (!findGame(gameId)) notFound();
  return <GameLevels gameId={gameId} />;
}
