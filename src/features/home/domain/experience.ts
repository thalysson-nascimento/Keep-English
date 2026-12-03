export function getStudyXp(wordCount: number, correctAnswers: number): number {
  return wordCount * 10 + correctAnswers * 5;
}
