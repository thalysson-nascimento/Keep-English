BEGIN ISOLATION LEVEL REPEATABLE READ;

CREATE TABLE "StudyReward" (
  "id" TEXT NOT NULL PRIMARY KEY, "userId" TEXT NOT NULL,
  "key" TEXT NOT NULL, "kind" TEXT NOT NULL, "sourceId" TEXT NOT NULL,
  "xp" INTEGER NOT NULL CHECK ("xp" >= 0),
  "stars" INTEGER NOT NULL DEFAULT 0 CHECK ("stars" >= 0),
  "perfectTests" INTEGER NOT NULL DEFAULT 0 CHECK ("perfectTests" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudyReward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StudyReward_key_key" ON "StudyReward"("key");
CREATE INDEX "StudyReward_userId_createdAt_idx" ON "StudyReward"("userId", "createdAt");

-- Preserve the exact existing XP balance and original activity dates. No retroactive stars or goal rewards.
INSERT INTO "StudyReward" ("id", "userId", "key", "kind", "sourceId", "xp", "createdAt")
SELECT 'legacy-word:' || "id", "userId", 'legacy-word:' || "id", 'LEGACY_XP', "id", 10, "createdAt"
FROM "Word" WHERE "userId" IS NOT NULL;
INSERT INTO "StudyReward" ("id", "userId", "key", "kind", "sourceId", "xp", "createdAt")
SELECT 'legacy-test:' || "id", "userId", 'legacy-test:' || "id", 'LEGACY_XP', "id", GREATEST("score", 0) * 5, "completedAt"
FROM "VocabularyTest" WHERE "userId" IS NOT NULL;

CREATE TABLE "StudyExam" (
  "id" TEXT NOT NULL PRIMARY KEY, "userId" TEXT NOT NULL, "dateKey" TEXT NOT NULL, "cycleKey" TEXT NOT NULL,
  "goal" INTEGER NOT NULL CHECK ("goal" IN (3, 5, 10, 15, 20)), "questions" JSONB NOT NULL,
  "bestStars" INTEGER NOT NULL DEFAULT 0 CHECK ("bestStars" BETWEEN 0 AND 3),
  "rewardedXp" INTEGER NOT NULL DEFAULT 0 CHECK ("rewardedXp" >= 0),
  "attemptCount" INTEGER NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudyExam_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StudyExam_userId_cycleKey_key" ON "StudyExam"("userId", "cycleKey");
CREATE TABLE "StudyTestSession" (
  "id" TEXT NOT NULL PRIMARY KEY, "examId" TEXT NOT NULL, "afterTestId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudyTestSession_examId_fkey" FOREIGN KEY ("examId") REFERENCES "StudyExam"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StudyTestSession_examId_afterTestId_key" ON "StudyTestSession"("examId", "afterTestId");
ALTER TABLE "VocabularyTest" ADD COLUMN "examId" TEXT, ADD COLUMN "sessionId" TEXT, ADD COLUMN "stars" INTEGER, ADD COLUMN "earnedXp" INTEGER;
CREATE UNIQUE INDEX "VocabularyTest_sessionId_key" ON "VocabularyTest"("sessionId");
CREATE INDEX "VocabularyTest_examId_score_idx" ON "VocabularyTest"("examId", "score");
ALTER TABLE "VocabularyTest" ADD CONSTRAINT "VocabularyTest_examId_fkey" FOREIGN KEY ("examId") REFERENCES "StudyExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VocabularyTest" ADD CONSTRAINT "VocabularyTest_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "StudyTestSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
