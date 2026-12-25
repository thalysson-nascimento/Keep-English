export const dailyGoals = [3, 5, 10, 15, 20] as const;
export const maxDailyGoal = Math.max(...dailyGoals);

export function getDailyGoalReward(goal: number): number {
  if (!dailyGoals.some((value) => value === goal))
    throw new Error("Invalid daily goal.");
  return goal * 2;
}

export function getTestStars(score: number, total: number): number {
  if (
    !Number.isInteger(score) ||
    !Number.isInteger(total) ||
    total <= 0 ||
    score < 0 ||
    score > total
  ) {
    throw new Error("Invalid test result.");
  }
  if (score === total) return 3;
  if (score * 100 >= total * 85) return 2;
  return score * 100 >= total * 70 ? 1 : 0;
}

export function getExamReward(goal: number, stars: number): number {
  if (
    !dailyGoals.some((value) => value === goal) ||
    !Number.isInteger(stars) ||
    stars < 0 ||
    stars > 3
  ) {
    throw new Error("Invalid exam reward.");
  }
  const multipliers = [0, 2, 3, 4];
  return goal * multipliers[stars];
}

export function getRewardImprovement(
  goal: number,
  stars: number,
  bestStars: number,
) {
  const currentReward = getExamReward(goal, stars);
  const previousReward = getExamReward(goal, bestStars);
  const nextBestStars = Math.max(stars, bestStars);
  return {
    bestStars: nextBestStars,
    earnedStars: nextBestStars - bestStars,
    earnedXp: Math.max(0, currentReward - previousReward),
    rewardedXp: Math.max(currentReward, previousReward),
    perfectTests: bestStars < 3 && nextBestStars === 3 ? 1 : 0,
  };
}
