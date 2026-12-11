import assert from "node:assert/strict";
import test from "node:test";
import type { DailyGoalsRepository } from "../src/features/home/application/daily-goals-repository";
import type { TestsRepository } from "../src/features/tests/application/tests-repository";
import { getTestAccessData } from "../src/features/tests/application/get-test-access-data";
import type { WordsRepository } from "../src/features/words/application/words-repository";

const now = new Date("2026-12-11T15:00:00Z");

function access(todayWords: number, todayGoal: number | null) {
  const words = {
    findAll: async () => [],
    countCreatedSince: async () => todayWords,
  } as unknown as WordsRepository;
  const goals = {
    // Only the first goal completed in a day is recorded (it carries the XP).
    findLatestCompletion: async () => ({
      dateKey: "2026-12-11",
      goal: 3,
      xp: 6,
      completedAt: now,
    }),
    findToday: async () =>
      todayGoal === null ? null : { dateKey: "2026-12-11", goal: todayGoal },
  } as unknown as DailyGoalsRepository;
  const tests = {
    findLatestCompletion: async () => null,
  } as unknown as TestsRepository;
  return getTestAccessData(words, goals, tests, now);
}

test("the test follows the biggest goal reached today", async () => {
  assert.equal((await access(5, 5)).goal, 5);
});

test("a raised goal not reached yet keeps the completed one", async () => {
  assert.equal((await access(4, 5)).goal, 3);
  assert.equal((await access(3, null)).goal, 3);
});
