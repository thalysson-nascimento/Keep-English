import type { TestAccessData } from "./get-test-access-data";
import type { VocabularyQuestion } from "../domain/vocabulary-test";

export interface ExamCompletion {
  status: "completed";
  examId: string;
  score: number;
  total: number;
  goal: number;
  stars: number;
  bestStars: number;
  earnedStars: number;
  earnedXp: number;
  rewardedXp: number;
  maxXp: number;
  attempts: number;
  completedAt: number;
}

export interface StudyExamRepository {
  open(
    data: TestAccessData,
    questions: VocabularyQuestion[],
    retryExamId?: string,
  ): Promise<{
    sessionId: string;
    examId: string;
    questions: VocabularyQuestion[];
    goal: number;
  } | null>;
  complete(
    sessionId: string,
    answers: { wordId: string; answer: string }[],
    now: Date,
    unlimitedTests: boolean,
  ): Promise<
    ExamCompletion | { status: "invalid" | "cooldown" | "goal" | "words" }
  >;
}
