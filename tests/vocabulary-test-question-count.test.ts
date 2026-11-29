import assert from "node:assert/strict";
import test from "node:test";
import { getVocabularyTestQuestionCount } from "../src/features/tests/domain/vocabulary-test";

test("test question count follows the completed daily goal", () => {
  assert.equal(getVocabularyTestQuestionCount(3, 20), 3);
  assert.equal(getVocabularyTestQuestionCount(5, 20), 5);
  assert.equal(getVocabularyTestQuestionCount(10, 20), 10);
  assert.equal(getVocabularyTestQuestionCount(15, 20), 15);
  assert.equal(getVocabularyTestQuestionCount(20, 20), 20);
});

test("test question count is limited to available words and supported maximum", () => {
  assert.equal(getVocabularyTestQuestionCount(5, 3), 3);
  assert.equal(getVocabularyTestQuestionCount(25, 30), 20);
  assert.equal(getVocabularyTestQuestionCount(null, 10), 0);
});
