import "server-only";
import { getUserEntitlements } from "@/features/billing/infrastructure/billing-service";
import { createPrismaTestsRepository } from "./prisma-tests-repository";

export async function getHomeTestAccess(userId: string, now: Date) {
  const testsRepository = createPrismaTestsRepository(userId);
  const [lastTestAt, entitlements] = await Promise.all([
    testsRepository.findLatestCompletion(),
    getUserEntitlements(userId),
  ]);

  return {
    unlimitedTests: entitlements.unlimitedTests,
    unlimitedWords: entitlements.unlimitedWords,
    cooldownBypass:
      !entitlements.unlimitedTests && lastTestAt
        ? await testsRepository.findRewardForTest(lastTestAt, now)
        : false,
    lastTestAt: lastTestAt?.getTime() ?? null,
  };
}
