import { notFound } from "next/navigation";
import { findGame, games } from "@/features/games/domain/game-catalog";
import { levelSizes } from "@/features/games/domain/game-rules";
import { GamePlay } from "@/features/games/presentation/game-play";

export function generateStaticParams() {
  return games.flatMap((game) =>
    levelSizes.map((_, index) => ({ gameId: game.id, level: `${index + 1}` })),
  );
}

export default async function GamePlayPage({
  params,
}: {
  params: Promise<{ gameId: string; level: string }>;
}) {
  const { gameId, level } = await params;
  const levelNumber = Number(level);
  if (!findGame(gameId) || !levelSizes[levelNumber - 1]) notFound();
  // Keyed so moving to the next level starts a fresh round.
  return (
    <GamePlay gameId={gameId} key={`${gameId}-${level}`} level={levelNumber} />
  );
}
