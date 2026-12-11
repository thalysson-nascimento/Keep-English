import type { Game, GameWord } from "./game-catalog";

// Each level brings 6 words the player has not seen in earlier levels.
export const levelSizes = [6, 6, 6, 6, 6] as const;

export interface GameAnswer {
  wordId: string;
  answer: string;
}

export function getLevelWords(game: Game, level: number): GameWord[] | null {
  const size = levelSizes[level - 1];
  if (!Number.isInteger(level) || !size) return null;
  const start = levelSizes.slice(0, level - 1).reduce((sum, n) => sum + n, 0);
  return game.words.slice(start, start + size);
}

// The sentence with the word in place, used as the saved word's example.
export function fillSentence(word: GameWord): string {
  const sentence = word.sentence.replace("___", word.en);
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

export function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isCorrectAnswer(word: GameWord, answer: string): boolean {
  return normalizeAnswer(answer) === word.en;
}

// Null when the answers are not exactly one per word of the level.
export function scoreLevel(
  game: Game,
  level: number,
  answers: readonly GameAnswer[],
) {
  const levelWords = getLevelWords(game, level);
  if (!levelWords || answers.length !== levelWords.length) return null;
  const byId = new Map(answers.map((answer) => [answer.wordId, answer.answer]));
  if (byId.size !== levelWords.length) return null;
  if (levelWords.some((word) => !byId.has(word.id))) return null;
  const correctIds = levelWords
    .filter((word) => isCorrectAnswer(word, byId.get(word.id) ?? ""))
    .map((word) => word.id);
  return { score: correctIds.length, total: levelWords.length, correctIds };
}

export function isLevelUnlocked(
  level: number,
  bestStars: Readonly<Record<number, number>>,
): boolean {
  if (!levelSizes[level - 1]) return false;
  return level === 1 || bestStars[level - 1] === 3;
}

export function getGameReward(total: number, stars: number): number {
  return total * [0, 2, 3, 4][stars];
}
