import {
  getDateKey,
  getDateStart,
  shiftDateKey,
} from "@/features/home/domain/home-date";
import type { RankingRepository } from "./ranking-repository";

export interface WeeklyRankingEntry {
  id: string;
  name: string;
  avatar: string;
  rank: number;
  total: number;
  days: number[];
  isCurrentUser: boolean;
  xp: number;
  stars: number;
  perfectTests: number;
  baseline: number;
}

export type RankingMode = "xp" | "stars" | "weekly";

export interface WeeklyRankingPage {
  items: WeeklyRankingEntry[];
  total: number;
  hasMore: boolean;
}

export interface WeeklyRankingComparison {
  me: WeeklyRankingEntry;
  others: WeeklyRankingEntry[];
  dayKeys: string[];
}

export interface WeeklyRanking {
  entries: WeeklyRankingEntry[];
  currentUser: WeeklyRankingEntry;
  top: WeeklyRankingEntry[];
  comparison: WeeklyRankingComparison;
}

export async function getWeeklyRanking(
  repository: RankingRepository,
  currentUserId: string,
  now: Date = new Date(),
  mode: RankingMode = "xp",
): Promise<WeeklyRanking> {
  const todayKey = getDateKey(now);
  const firstDayKey = shiftDateKey(todayKey, -6);
  const dayKeys = Array.from({ length: 7 }, (_, index) =>
    shiftDateKey(firstDayKey, index),
  );
  const firstDay = getDateStart(firstDayKey);
  const [users, rewards] = await Promise.all([
    repository.findUsers(),
    repository.findRewardsCreatedSince(firstDay),
  ]);
  const pointsByUser = new Map<string, Map<string, number>>();

  for (const user of users) {
    pointsByUser.set(user.id, new Map());
  }

  for (const reward of rewards) {
    addPoints(
      pointsByUser,
      reward.userId,
      getDateKey(reward.createdAt),
      mode === "stars" ? reward.stars : reward.xp,
    );
  }

  const entries = users
    .map((user) => {
      const dailyPoints = pointsByUser.get(user.id);
      const days = dayKeys.map((key) => {
        return dailyPoints?.get(key) ?? 0;
      });

      const weeklyTotal = days.reduce((sum, points) => sum + points, 0);
      const total =
        mode === "weekly"
          ? weeklyTotal
          : mode === "stars"
            ? user.stars
            : user.xp;
      return {
        ...user,
        rank: 0,
        total,
        baseline: total - weeklyTotal,
        days,
        isCurrentUser: user.id === currentUserId,
      };
    })
    .sort(
      (a, b) =>
        b.total - a.total ||
        (mode === "stars"
          ? b.xp - a.xp || b.perfectTests - a.perfectTests
          : 0) ||
        a.id.localeCompare(b.id),
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));

  const currentUser = entries.find((entry) => entry.isCurrentUser);

  if (!currentUser) {
    throw new Error("The authenticated user was not found in the ranking.");
  }

  return {
    entries,
    currentUser,
    top: entries.slice(0, 3),
    comparison: {
      me: currentUser,
      others: findNearbyEntries(entries, currentUser),
      dayKeys,
    },
  };
}

export function getWeeklyRankingPage(
  entries: WeeklyRankingEntry[],
  offset: number,
  limit: number,
): WeeklyRankingPage {
  const items = entries.slice(offset, offset + limit);

  return {
    items,
    total: entries.length,
    hasMore: offset + limit < entries.length,
  };
}

function addPoints(
  pointsByUser: Map<string, Map<string, number>>,
  userId: string,
  dateKey: string,
  points: number,
): void {
  const dailyPoints = pointsByUser.get(userId);

  if (!dailyPoints) {
    return;
  }

  dailyPoints.set(dateKey, (dailyPoints.get(dateKey) ?? 0) + points);
}

function findNearbyEntries(
  entries: WeeklyRankingEntry[],
  currentUser: WeeklyRankingEntry,
): WeeklyRankingEntry[] {
  const index = currentUser.rank - 1;
  const above = entries.slice(Math.max(0, index - 2), index).reverse();
  const below = entries.slice(index + 1, index + 3);

  return [...above, ...below].slice(0, 2);
}
