import type { WordsRepository } from "@/features/words/application/words-repository";
import { getDateKey, getDateStart } from "../domain/home-date";
import { shiftCalendarMonth } from "../domain/activity-calendar";
import type { HomeActivityData } from "./home-activity.schema";

export async function getHomeActivityData(
  words: WordsRepository,
  month: string,
  now: Date = new Date(),
): Promise<HomeActivityData> {
  const today = getDateKey(now);
  const dates = await words.findCreatedSince(
    getDateStart(`${month}-01`),
    getDateStart(`${shiftCalendarMonth(month, 1)}-01`),
  );
  return {
    month,
    today,
    activeDays: [...new Set(dates.map(getDateKey))]
      .filter((date) => date <= today)
      .sort(),
  };
}
