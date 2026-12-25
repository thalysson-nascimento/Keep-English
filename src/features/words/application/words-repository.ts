import type { NewWord, Word } from "@/features/words/domain/word";

export interface GoalCompletionContext {
  dateKey: string;
  unlimitedWords?: boolean;
}

export class DailyGoalRequiredError extends Error {
  constructor() {
    super("A daily goal must be defined for the current study date.");
    this.name = "DailyGoalRequiredError";
  }
}

export interface WordsRepository {
  countCreatedSince(date: Date): Promise<number>;
  create(
    word: NewWord,
    goalCompletion: GoalCompletionContext,
  ): Promise<Word | null>;
  delete(id: string): Promise<boolean>;
  existsByWordKey(wordKey: string): Promise<boolean>;
  findCreatedSince(date: Date, until?: Date): Promise<Date[]>;
  findAll(): Promise<Word[]>;
  findAllCreatedAt(): Promise<Date[]>;
  findPage(
    query: string,
    offset: number,
    limit: number,
  ): Promise<{ words: Word[]; total: number }>;
  findRecent(limit: number): Promise<Word[]>;
  getCount(): Promise<number>;
  search(query: string): Promise<{
    words: Word[];
    total: number;
  }>;
}
