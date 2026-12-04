export interface VocabularyTestResult {
  score: number;
  total: number;
  completedAt: Date;
}

export interface StoredVocabularyTestResult extends VocabularyTestResult {
  id: string;
  examId?: string | null;
  stars?: number | null;
  earnedXp?: number | null;
  exam?: {
    goal: number;
    bestStars: number;
    rewardedXp: number;
    attemptCount: number;
    bestScore: number;
  } | null;
}

export interface TestsRepository {
  findAll(): Promise<StoredVocabularyTestResult[]>;
  findLatestCompletion(): Promise<Date | null>;
  findRewardForTest(completedAt: Date, now: Date): Promise<boolean>;
}
