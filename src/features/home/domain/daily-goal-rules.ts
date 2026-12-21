import { shiftDateKey } from "./home-date";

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
