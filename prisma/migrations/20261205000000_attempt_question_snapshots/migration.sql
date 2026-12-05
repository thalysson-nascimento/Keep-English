BEGIN;

ALTER TABLE "StudyTestSession" ADD COLUMN "questions" JSONB;

-- Preserve the exact question set of attempts that were already open.
-- Nullable during rollout so the previous application version can still create sessions.
UPDATE "StudyTestSession" AS session
SET "questions" = exam."questions"
FROM "StudyExam" AS exam
WHERE session."examId" = exam."id";

COMMIT;
