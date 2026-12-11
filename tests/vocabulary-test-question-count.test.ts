import assert from "node:assert/strict";
import test from "node:test";
import {
  createVocabularyQuestions,
  getVocabularyTestQuestionCount,
} from "../src/features/tests/domain/vocabulary-test";

test("test question count follows the completed daily goal", () => {
  assert.equal(getVocabularyTestQuestionCount(3, 20), 3);
  assert.equal(getVocabularyTestQuestionCount(5, 20), 5);
  assert.equal(getVocabularyTestQuestionCount(10, 20), 10);
  assert.equal(getVocabularyTestQuestionCount(15, 20), 15);
  assert.equal(getVocabularyTestQuestionCount(20, 20), 20);
});

test("question selection includes older vocabulary and keeps the full catalog unchanged", (context) => {
  const words = Array.from({ length: 8 }, (_, index) => ({
    id: `word-${index}`,
    word: `english-${index}`,
    translation: `portugues-${index}`,
  }));
  const original = words.map((word) => ({ ...word }));
  let draws = 0;
  context.mock.method(Math, "random", () => (draws++ === 0 ? 0 : 0.999999));
  const questions = createVocabularyQuestions(
    words,
    getVocabularyTestQuestionCount(3, words.length),
  );
  assert.equal(questions.length, 3);
  assert.equal(new Set(questions.map((question) => question.id)).size, 3);
  assert.ok(questions.some((question) => question.id === words.at(-1)?.id));
  assert.deepEqual(words, original);
  for (const question of questions) {
    assert.equal(question.options?.length, 4);
    assert.equal(new Set(question.options).size, 4);
    assert.ok(question.options?.includes(question.word));
  }
});

test("fresh draws vary their sample and preserve typing and multiple-choice mechanics", (context) => {
  const words = Array.from({ length: 8 }, (_, index) => ({
    id: `word-${index}`,
    word: `english-${index}`,
    translation: `portugues-${index}`,
  }));
  const random = context.mock.method(Math, "random", () => 0.999999);
  const first = createVocabularyQuestions(words, 3);
  random.mock.mockImplementation(() => 0);
  const next = createVocabularyQuestions(words, 3);
  assert.notDeepEqual(
    first.map((question) => question.id),
    next.map((question) => question.id),
  );
  assert.ok(next.every((question) => question.options === null));
  random.mock.mockImplementation(() => 0.999999);
  assert.ok(
    createVocabularyQuestions(words.slice(0, 3), 3).every(
      (question) => question.options === null,
    ),
  );
});

test("test question count is limited to available words and supported maximum", () => {
  assert.equal(getVocabularyTestQuestionCount(5, 3), 3);
  assert.equal(getVocabularyTestQuestionCount(25, 30), 20);
  assert.equal(getVocabularyTestQuestionCount(null, 10), 0);
});

test("a new attempt draws words left out of the previous one first", () => {
  const words = Array.from({ length: 10 }, (_, index) => ({
    id: `word-${index}`,
    word: `english-${index}`,
    translation: `portugues-${index}`,
  }));
  const previous = ["word-0", "word-1", "word-2", "word-3", "word-4"];
  for (let run = 0; run < 20; run++) {
    const ids = createVocabularyQuestions(words, 5, previous).map(
      (question) => question.id,
    );
    assert.deepEqual(
      ids.filter((id) => previous.includes(id)),
      [],
    );
  }
  // With too few unused words, the rest come from the previous attempt.
  const ids = createVocabularyQuestions(words.slice(0, 7), 5, previous).map(
    (question) => question.id,
  );
  assert.equal(new Set(ids).size, 5);
  assert.ok(ids.includes("word-5") && ids.includes("word-6"));
});
