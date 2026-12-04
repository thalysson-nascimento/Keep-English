import { normalizeAnswer, type VocabularyQuestion } from "./vocabulary-test";

export function gradeExam(
  questions: VocabularyQuestion[],
  answers: { wordId: string; answer: string }[],
): number | null {
  if (!questions.length || answers.length !== questions.length) return null;
  const byId = new Map(
    questions.map((question) => [question.id, question.word]),
  );
  if (new Set(answers.map((answer) => answer.wordId)).size !== questions.length)
    return null;
  if (answers.some((answer) => !byId.has(answer.wordId))) return null;
  return answers.reduce(
    (score, answer) =>
      score +
      Number(
        normalizeAnswer(answer.answer) ===
          normalizeAnswer(byId.get(answer.wordId) ?? ""),
      ),
    0,
  );
}
