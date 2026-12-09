BEGIN;
-- Backfilled game words used "game_<hit id>" ids, which the words API rejects
-- because it expects cuids. "cg<hit id>" keeps them unique and cuid-shaped.
UPDATE "Word"
SET "id" = 'cg' || substring("id" FROM 6)
WHERE "source" = 'game' AND "id" LIKE 'game\_%';
COMMIT;
