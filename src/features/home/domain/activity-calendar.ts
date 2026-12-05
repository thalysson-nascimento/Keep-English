import { shiftDateKey } from "./home-date";

export const firstCalendarMonth = "1900-01";

export function shiftCalendarMonth(month: string, offset: number): string {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function getCalendarDays(month: string): (string | null)[] {
  const firstDay = `${month}-01`;
  const offset = new Date(`${firstDay}T12:00:00Z`).getUTCDay();
  const nextMonth = shiftCalendarMonth(month, 1);
  const days: (string | null)[] = Array.from({ length: offset }, () => null);
  for (let day = firstDay; day < `${nextMonth}-01`; day = shiftDateKey(day, 1))
    days.push(day);
  while (days.length % 7 !== 0) days.push(null);
  return days;
}
