import assert from "node:assert/strict";
import test from "node:test";
import { canSaveWord } from "../src/features/home/domain/daily-goal-rules";
import {
  dailyGoals,
  getDailyGoalReward,
  getExamReward,
  getRewardImprovement,
  getTestStars,
} from "../src/features/gamification/domain/study-rewards";
import { gradeExam } from "../src/features/tests/domain/grade-exam";
import { getWeeklyRanking } from "../src/features/ranking/application/weekly-ranking";
import type { RankingRepository } from "../src/features/ranking/application/ranking-repository";
import { getDateKey } from "../src/features/home/domain/home-date";

test("star boundaries use the exact score, including values that visually round up", () => {
  for (const [score, expected] of [
    [0, 0],
    [5000, 0],
    [6999, 0],
    [7000, 1],
    [8499, 1],
    [8500, 2],
    [9999, 2],
    [10000, 3],
  ]) {
    assert.equal(getTestStars(score, 10000), expected);
  }
  for (const [score, total] of [
    [0, 0],
    [-1, 5],
    [6, 5],
    [1.5, 5],
    [NaN, 5],
  ])
    assert.throws(() => getTestStars(score, total));
  assert.equal(getTestStars(2, 3), 0);
  assert.equal(getTestStars(3, 3), 3);
  assert.equal(getTestStars(4, 5), 1);
});

test("star ranking has stable ties and the weekly filter uses calendar dates in the app's time zone", async () => {
  const users = [
    { id: "a", name: "A", avatar: "", xp: 200, stars: 3, perfectTests: 1 },
    { id: "b", name: "B", avatar: "", xp: 200, stars: 3, perfectTests: 2 },
    { id: "c", name: "C", avatar: "", xp: 50, stars: 4, perfectTests: 0 },
    { id: "d", name: "D", avatar: "", xp: 200, stars: 3, perfectTests: 2 },
  ];
  const rewards = [
    {
      userId: "a",
      xp: 10,
      stars: 0,
      createdAt: new Date("2026-11-26T02:59:59.999Z"),
    },
    {
      userId: "a",
      xp: 20,
      stars: 1,
      createdAt: new Date("2026-11-26T03:00:00Z"),
    },
  ];
  const repository: RankingRepository = {
    async findUsers() {
      return users;
    },
    async findRewardsCreatedSince(date) {
      return rewards.filter((reward) => reward.createdAt >= date);
    },
  };
  const now = new Date("2026-12-03T02:59:59Z");
  assert.equal(getDateKey(now), "2026-12-02");
  assert.equal(getDateKey(new Date("2026-12-03T03:00:00Z")), "2026-12-03");
  const stars = await getWeeklyRanking(repository, "d", now, "stars");
  assert.deepEqual(
    stars.entries.map((entry) => entry.id),
    ["c", "b", "d", "a"],
  );
  assert.equal(
    (await getWeeklyRanking(repository, "a", now)).currentUser.total,
    200,
  );
  assert.equal(
    (await getWeeklyRanking(repository, "a", now, "weekly")).currentUser.total,
    20,
  );
});

test("all daily goals and all four star ratings follow the official XP table", () => {
  const rewards = [
    [0, 6, 9, 12],
    [0, 10, 15, 20],
    [0, 20, 30, 40],
    [0, 30, 45, 60],
    [0, 40, 60, 80],
  ];
  dailyGoals.forEach((goal, index) => {
    assert.equal(getDailyGoalReward(goal), [6, 10, 20, 30, 40][index]);
    rewards[index].forEach((xp, stars) =>
      assert.equal(getExamReward(goal, stars), xp),
    );
  });
  assert.throws(() => getExamReward(7, 3));
  assert.throws(() => getExamReward(20, 4));
});

test("retries award only improvements, never remove XP, and cap one exam at 80 XP", () => {
  let bestStars = 0;
  let totalXp = 0;
  let totalStars = 0;
  let perfectTests = 0;
  for (const stars of [1, 0, 1, 2, 2, 3, 3]) {
    const result = getRewardImprovement(20, stars, bestStars);
    bestStars = result.bestStars;
    totalXp += result.earnedXp;
    totalStars += result.earnedStars;
    perfectTests += result.perfectTests;
  }
  assert.deepEqual(
    { totalXp, totalStars, perfectTests },
    { totalXp: 80, totalStars: 3, perfectTests: 1 },
  );
});

test("grading uses the server question snapshot and rejects duplicate or foreign IDs", () => {
  const questions = [
    { id: "a", word: "apple", translation: "maçã", options: null },
    { id: "b", word: "tree", translation: "árvore", options: null },
  ];
  assert.equal(
    gradeExam(questions, [
      { wordId: "a", answer: "APPLE" },
      { wordId: "b", answer: "wrong" },
    ]),
    1,
  );
  assert.equal(
    gradeExam(questions, [
      { wordId: "a", answer: "apple" },
      { wordId: "a", answer: "apple" },
    ]),
    null,
  );
  assert.equal(
    gradeExam(questions, [
      { wordId: "a", answer: "apple" },
      { wordId: "foreign", answer: "tree" },
    ]),
    null,
  );
  assert.equal(gradeExam([], []), null);
});

test("only Premium saves words after the biggest daily goal", () => {
  assert.equal(canSaveWord(null, 0, true), false);
  assert.equal(canSaveWord(20, 19, false), true);
  assert.equal(canSaveWord(20, 20, false), false);
  assert.equal(canSaveWord(5, 5, true), false);
  assert.equal(canSaveWord(20, 20, true), true);
  assert.equal(canSaveWord(20, 300, true), true);
});
