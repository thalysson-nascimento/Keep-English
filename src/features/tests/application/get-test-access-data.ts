import type { DailyGoalsRepository } from "@/features/home/application/daily-goals-repository";
import { getDateKey, getDateStart } from "@/features/home/domain/home-date";
import type { WordsRepository } from "@/features/words/application/words-repository";
import type { TestsRepository } from "./tests-repository";
import type { VocabularyTestWord } from "@/features/tests/domain/vocabulary-test";

export interface TestAccessData {
  words: VocabularyTestWord[];
  goal: number | null;
  todayWords: number;
  lastTestAt: number | null;
  now: number;
  cooldownBypass: boolean;
  unlimitedTests: boolean;
}

export async function getTestAccessData(
  wordsRepository: WordsRepository,
  goalsRepository: DailyGoalsRepository,
  testsRepository: TestsRepository,
  now: Date = new Date(),
  unlimitedTests = false,
): Promise<TestAccessData> {
  const todayKey = getDateKey(now);
  const [words, todayWords, latestGoalCompletion, lastTestAt, premiumGoal] =
    await Promise.all([
      wordsRepository.findAll(),
      wordsRepository.countCreatedSince(getDateStart(todayKey)),
      goalsRepository.findLatestCompletion(todayKey),
      testsRepository.findLatestCompletion(),
      unlimitedTests
        ? goalsRepository.findToday(todayKey)
        : Promise.resolve(null),
    ]);

  return {
    unlimitedTests,
    cooldownBypass:
      !unlimitedTests && lastTestAt
        ? await testsRepository.findRewardForTest(lastTestAt, now)
        : false,
    words: words.map(({ id, word, translation }) => ({
      id,
      word,
      translation,
    })),
    goal: unlimitedTests
      ? (premiumGoal?.goal ?? null)
      : (latestGoalCompletion?.goal ?? null),
    todayWords,
    lastTestAt: lastTestAt?.getTime() ?? null,
    now: now.getTime(),
  };
}
