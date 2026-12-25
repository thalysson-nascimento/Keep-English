import { maxDailyGoal } from "@/features/gamification/domain/study-rewards";
import { shiftDateKey } from "./home-date";

/** A reached goal must be raised before saving more words. Premium has no limit after the biggest one. */
export function canSaveWord(
  goal: number | null,
  todayCount: number,
  unlimitedWords = false,
): boolean {
  if (goal === null) return false;
  return todayCount < goal || (unlimitedWords && todayCount >= maxDailyGoal);
}

/** A bigger goal after reaching today's one reopens today; other changes wait a day. */
export function getGoalEffectiveDate(
  dateKey: string,
  activeGoal: number | null,
  todayCount: number,
  goal: number,
): string {
  const replacesToday =
    activeGoal === null || (todayCount >= activeGoal && goal > todayCount);
  return replacesToday ? dateKey : shiftDateKey(dateKey, 1);
}
