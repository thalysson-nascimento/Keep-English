import assert from "node:assert/strict";
import test from "node:test";
import {
  getCalendarDays,
  shiftCalendarMonth,
} from "../src/features/home/domain/activity-calendar";
import { activityMonthSchema } from "../src/features/home/application/home-activity.schema";

test("calendar aligns weekdays and handles leap years and year boundaries", () => {
  const leap = getCalendarDays("2024-02");
  assert.equal(leap.indexOf("2024-02-01"), 4);
  assert.equal(leap.filter(Boolean).length, 29);
  assert.equal(leap.at(-3), "2024-02-29");
  assert.equal(leap.length % 7, 0);
  assert.equal(getCalendarDays("2026-11")[0], "2026-11-01");
  assert.equal(shiftCalendarMonth("2026-12", 1), "2027-01");
  assert.equal(shiftCalendarMonth("2026-01", -1), "2025-12");
});

test("activity month rejects malformed and out-of-range input", () => {
  for (const value of [
    "2026-00",
    "2026-13",
    "2026-2",
    "2026-02-01",
    "0000-01",
    "anything",
    "2026-12\n",
  ])
    assert.equal(activityMonthSchema.safeParse(value).success, false);
  assert.equal(activityMonthSchema.safeParse("2026-12").success, true);
});
