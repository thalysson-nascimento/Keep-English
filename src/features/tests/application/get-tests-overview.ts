import { getGoalValidationData } from "@/features/home/application/get-home-data";
import type { DailyGoalsRepository } from "@/features/home/application/daily-goals-repository";
import type { WordsRepository } from "@/features/words/application/words-repository";
import type {
  StoredVocabularyTestResult,
  TestsRepository,
} from "./tests-repository";

export interface VocabularyTestRecord {
  id: string;
  score: number;
  total: number;
  completedAt: number;
  stars: number | null;
  xp: number | null;
  attempts: number;
  goal: number | null;
}

export interface TestsOverviewData {
  total: number;
  bestScore: number | null;
  averageScore: number | null;
  latestScore: number | null;
  records: VocabularyTestRecord[];
  access: {
    wordCount: number;
    goal: number | null;
    todayWords: number;
    lastTestAt: number | null;
    now: number;
    unlimitedTests: boolean;
    cooldownBypass: boolean;
  };
}

function getPercentage(score: number, total: number): number {
  return Math.round((score / total) * 100);
}

function getHistoryRecords(
  results: StoredVocabularyTestResult[],
): VocabularyTestRecord[] {
  const history = new Map<
    string,
    { latest: StoredVocabularyTestResult; best: StoredVocabularyTestResult }
  >();
  for (const result of results) {
    const key = result.examId ?? result.id;
    const record = history.get(key);
    if (!record) {
      history.set(key, { latest: result, best: result });
      continue;
    }
    if (result.score * record.best.total > record.best.score * result.total)
      record.best = result;
  }
  return [...history.values()].map(({ latest, best }) => ({
    id: latest.id,
    score: best.score,
    total: best.total,
    completedAt: latest.completedAt.getTime(),
    stars: latest.exam?.bestStars ?? null,
    xp: latest.exam?.rewardedXp ?? null,
    attempts: latest.exam?.attemptCount ?? 1,
    goal: latest.exam?.goal ?? null,
  }));
}

export async function getTestsOverviewData(
  testsRepository: TestsRepository,
  wordsRepository: WordsRepository,
  goalsRepository: DailyGoalsRepository,
  now: Date = new Date(),
  unlimitedTests = false,
): Promise<TestsOverviewData> {
  const [results, wordCount, goalData] = await Promise.all([
    testsRepository.findAll(),
    wordsRepository.getCount(),
    getGoalValidationData(wordsRepository, goalsRepository, now),
  ]);
  const percentages = results.map(({ score, total }) =>
    getPercentage(score, total),
  );
  const averageScore =
    percentages.length > 0
      ? Math.round(
          percentages.reduce((sum, percentage) => sum + percentage, 0) /
            percentages.length,
        )
      : null;

  return {
    total: results.length,
    bestScore: percentages.length > 0 ? Math.max(...percentages) : null,
    averageScore,
    latestScore: percentages[0] ?? null,
    records: getHistoryRecords(results),
    access: {
      unlimitedTests,
      cooldownBypass:
        !unlimitedTests && results[0]
          ? await testsRepository.findRewardForTest(results[0].completedAt, now)
          : false,
      wordCount,
      goal: goalData.dailyGoal?.goal ?? null,
      todayWords: goalData.todayWords,
      lastTestAt: results[0]?.completedAt.getTime() ?? null,
      now: now.getTime(),
    },
  };
}
