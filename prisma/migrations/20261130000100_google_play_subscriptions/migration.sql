ALTER TABLE "User" ADD COLUMN "googlePlayAccountId" TEXT;
CREATE UNIQUE INDEX "User_googlePlayAccountId_key" ON "User"("googlePlayAccountId");

CREATE TABLE "PlaySubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purchaseToken" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "basePlanId" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "autoRenewing" BOOLEAN NOT NULL DEFAULT false,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "lastVerifiedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlaySubscription_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlaySubscription_purchaseToken_key" ON "PlaySubscription"("purchaseToken");
CREATE INDEX "PlaySubscription_userId_expiresAt_idx" ON "PlaySubscription"("userId", "expiresAt");
ALTER TABLE "PlaySubscription" ADD CONSTRAINT "PlaySubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
