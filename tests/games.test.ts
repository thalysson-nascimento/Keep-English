import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { findGame, games } from "../src/features/games/domain/game-catalog";
import {
  getGameReward,
  getLevelWords,
  isLevelUnlocked,
  levelSizes,
  scoreLevel,
} from "../src/features/games/domain/game-rules";

test("six games, 30 unique words each, all with drawings and a blank", () => {
  assert.equal(games.length, 6);
  for (const game of games) {
    assert.equal(game.words.length, 30, game.id);
    assert.equal(new Set(game.words.map((w) => w.id)).size, 30, game.id);
    assert.ok(
      game.words.some((w) => w.id === game.cover),
      game.id,
    );
    for (const word of game.words) {
      assert.ok(word.sentence.includes("___"), word.id);
      assert.ok(
        existsSync(`public/games/${game.id}/${word.id}.webp`),
        `${game.id}/${word.id}`,
      );
    }
  }
});

test("every level has 6 words never seen in another level", () => {
  const body = findGame("body")!;
  assert.deepEqual(levelSizes, [6, 6, 6, 6, 6]);
  const ids = levelSizes.flatMap((_, index) =>
    getLevelWords(body, index + 1)!.map((word) => word.id),
  );
  assert.equal(ids.length, 30);
  assert.equal(new Set(ids).size, 30);
  assert.equal(getLevelWords(body, 0), null);
  assert.equal(getLevelWords(body, 6), null);
});

test("scoring needs every level word once and ignores case and spaces", () => {
  const body = findGame("body")!;
  const levelWords = getLevelWords(body, 1)!;
  const answers = levelWords.map((word) => ({
    wordId: word.id,
    answer: ` ${word.en.toUpperCase()}  `,
  }));
  answers[0] = { wordId: levelWords[0].id, answer: "wrong" };
  const result = scoreLevel(body, 1, answers);
  assert.deepEqual(result, {
    score: 5,
    total: 6,
    correctIds: levelWords.slice(1).map((word) => word.id),
  });
  assert.equal(scoreLevel(body, 1, answers.slice(1)), null);
  assert.equal(scoreLevel(body, 1, [...answers.slice(1), answers[1]]), null);
  assert.equal(
    scoreLevel(body, 1, [
      ...answers.slice(1),
      { wordId: "heart", answer: "heart" },
    ]),
    null,
  );
});

test("a level opens only after a perfect previous level", () => {
  assert.equal(isLevelUnlocked(1, {}), true);
  assert.equal(isLevelUnlocked(2, { 1: 2 }), false);
  assert.equal(isLevelUnlocked(2, { 1: 3 }), true);
  assert.equal(isLevelUnlocked(6, { 5: 3 }), false);
});

test("XP follows the exam multipliers per question", () => {
  assert.equal(getGameReward(6, 0), 0);
  assert.equal(getGameReward(6, 1), 12);
  assert.equal(getGameReward(20, 3), 80);
});

test("a round asks every level word once with four distinct options", async () => {
  const { buildQuestions } =
    await import("../src/features/games/domain/game-session");
  const fruits = findGame("fruits")!;
  const round = buildQuestions(fruits, 3, 42);
  assert.deepEqual(
    round.map((q) => q.word.id).sort(),
    getLevelWords(fruits, 3)!
      .map((w) => w.id)
      .sort(),
  );
  for (const question of round) {
    assert.equal(new Set(question.options).size, 4);
    assert.ok(question.options.includes(question.word.en));
  }
  assert.deepEqual(
    new Set(round.map((q) => q.type)),
    new Set(["choice", "type", "listen"]),
  );
  assert.deepEqual(buildQuestions(fruits, 3, 42), round);
  assert.notDeepEqual(buildQuestions(fruits, 3, 43), round);
});
