import type { TranslationKey } from "@/shared/i18n/messages";

const titleKeys: Record<string, TranslationKey> = {
  body: "games.body",
  house: "games.house",
  fruits: "games.fruits",
  airport: "games.airport",
  animals: "games.animals",
  clothes: "games.clothes",
};

export function getGameTitleKey(gameId: string): TranslationKey {
  return titleKeys[gameId] ?? "games.title";
}

export function getWordImage(gameId: string, wordId: string): string {
  return `/games/${gameId}/${wordId}.webp`;
}

// 3D art for game covers and the games screen (trophy and star included).
export function getCoverImage(name: string): string {
  return `/games/covers/${name}.webp`;
}
