"use client";

import { z } from "zod";
import {
  ApiRequestError,
  requestApiJson,
  subscribeToAccountDataChanged,
} from "@/shared/lib/api-client";
import { useI18n } from "@/shared/i18n/locale-provider";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import styles from "@/shared/components/app-shell.module.css";
import { ActivityCalendarSheet } from "./activity-calendar-sheet";

const headerStatsSchema = z.object({
  streak: z.number().int().nonnegative(),
  xp: z.number().int().nonnegative(),
});

type HeaderStats = z.infer<typeof headerStatsSchema>;

export function HomeHeaderStats() {
  const { t } = useI18n();
  const router = useRouter();
  const [stats, setStats] = useState<HeaderStats | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isActivityOpen, setIsActivityOpen] = useState(false);

  const loadStats = useCallback(
    () =>
      requestApiJson("/api/home/summary", headerStatsSchema, {
        cache: "no-store",
      }),
    [],
  );

  useEffect(() => {
    const updateStats = () => {
      void loadStats()
        .then((result) => {
          setStats(result);
          setHasError(false);
        })
        .catch((error: unknown) => {
          if (error instanceof ApiRequestError && error.status === 401) {
            router.replace("/login");
            return;
          }

          setHasError(true);
        });
    };

    updateStats();
    return subscribeToAccountDataChanged(updateStats);
  }, [loadStats, router]);

  if (!stats) {
    return (
      <div
        aria-label={hasError ? t("home.loadFailed") : t("common.loading")}
        aria-live="polite"
        className={styles.headerStats}
        role={hasError ? "alert" : "status"}
      >
        {hasError && t("home.loadFailed")}
      </div>
    );
  }

  return (
    <div className={styles.headerStats} aria-label={t("home.header.progress")}>
      <button
        className={styles.streakStat}
        type="button"
        aria-label={t("activity.open")}
        aria-haspopup="dialog"
        aria-expanded={isActivityOpen}
        onClick={() => setIsActivityOpen(true)}
      >
        <span aria-hidden="true">🔥</span>
        {stats.streak}
      </button>
      <span className={styles.xpStat} title={t("home.header.totalXp")}>
        <span aria-hidden="true">✦</span>
        {stats.xp} XP
      </span>
      {isActivityOpen && (
        <ActivityCalendarSheet
          streak={stats.streak}
          onClose={() => setIsActivityOpen(false)}
        />
      )}
    </div>
  );
}
