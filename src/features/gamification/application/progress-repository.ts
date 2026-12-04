export interface StudyProgress {
  xp: number;
  stars: number;
  perfectTests: number;
}

export interface ProgressRepository {
  getTotals(): Promise<StudyProgress>;
}
