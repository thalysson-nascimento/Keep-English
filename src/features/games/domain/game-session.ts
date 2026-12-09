import type { Game, GameWord } from "./game-catalog";
import { getLevelWords } from "./game-rules";

export type QuestionType = "choice" | "type" | "listen";

export interface GameQuestion {
  word: GameWord;
  type: QuestionType;
  options: string[];
}

const typeCycle: readonly QuestionType[] = [
  "choice",
  "type",
  "choice",
  "listen",
];

// Seeded so the server render and the browser build the same round.
function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildQuestions(
  game: Game,
  level: number,
  seed: number,
): GameQuestion[] {
  const random = createRandom(seed);
  const levelWords = getLevelWords(game, level) ?? [];
  return shuffle(levelWords, random).map((word, index) => {
    const distractors = shuffle(
      game.words.filter((other) => other.id !== word.id),
      random,
    ).slice(0, 3);
    return {
      word,
      type: typeCycle[index % typeCycle.length],
      options: shuffle([word, ...distractors], random).map(
        (option) => option.en,
      ),
    };
  });
}
