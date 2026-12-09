BEGIN;
-- CreateTable
CREATE TABLE "GameLevelProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "bestStars" INTEGER NOT NULL,
    "bestScore" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameLevelProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameWordHit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "wordId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameWordHit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GameLevelProgress_userId_gameId_level_key" ON "GameLevelProgress"("userId", "gameId", "level");

-- CreateIndex
CREATE UNIQUE INDEX "GameWordHit_userId_gameId_wordId_key" ON "GameWordHit"("userId", "gameId", "wordId");

-- AddForeignKey
ALTER TABLE "GameLevelProgress" ADD CONSTRAINT "GameLevelProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameWordHit" ADD CONSTRAINT "GameWordHit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
