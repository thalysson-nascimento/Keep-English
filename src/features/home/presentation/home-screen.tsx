"use client";

import { PremiumDialog } from "@/features/billing/presentation/premium-dialog";
import { ReferralBanner } from "@/features/referral/presentation/referral-banner";
import { GamesHomeCard } from "@/features/games/presentation/games-home-card";
import {
  ApiRequestError,
  notifyAccountDataChanged,
  requestApiJson,
} from "@/shared/lib/api-client";
import {
  homeResponseSchema,
  type HomeApiData,
} from "@/features/home/application/home-api.schema";
import {
  formatTestCountdown,
  getTestCooldownRemaining,
  getTestLockReason,
} from "@/features/tests/domain/vocabulary-test";
import type { Word } from "@/features/words/domain/word";
import { wordsPageResponseSchema } from "@/features/words/application/words-api.schema";
import { WordFormSheet } from "@/features/words/presentation/components/word-form-sheet";
import { HomeSkeleton } from "@/features/home/presentation/home-skeleton";
import {
  WordList,
  WordListSkeleton,
} from "@/features/words/presentation/components/word-list";
import { Infinity as InfinityIcon, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/shared/i18n/locale-provider";
import styles from "./home-screen.module.css";
import { RewardedTestButton } from "@/features/tests/presentation/rewarded-test-button";
import {
  dailyGoals,
  getDailyGoalReward,
  maxDailyGoal,
} from "@/features/gamification/domain/study-rewards";
import { getDateKey } from "@/features/home/domain/home-date";

interface HomeScreenProps {
  initialData: HomeApiData;
  initialNow: number;
  lastTestAt: number | null;
}

// Premium choice after the biggest goal. It only reopens the form, so it stays on this device and is never sent.
const unlimitedGoal = Infinity;
const unlimitedDayKey = "keep-english:unlimited-words-day";

export function HomeScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [data, setData] = useState<HomeApiData | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  const loadData = useCallback(
    (signal?: AbortSignal) =>
      requestApiJson("/api/home", homeResponseSchema, {
        cache: "no-store",
        signal,
      }),
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal)
      .then(setData)
      .then(() => setError(""))
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        if (
          requestError instanceof ApiRequestError &&
          requestError.status === 401
        ) {
          router.replace("/login");
          return;
        }

        setError(t("home.loadFailed"));
      });

    return () => controller.abort();
  }, [loadData, retry, router, t]);

  useEffect(() => {
    const handleDataChanged = () => {
      void loadData()
        .then(setData)
        .then(() => setError(""))
        .catch(() => setError(t("home.loadFailed")));
    };
    window.addEventListener(
      "keep-english:account-data-changed",
      handleDataChanged,
    );

    return () =>
      window.removeEventListener(
        "keep-english:account-data-changed",
        handleDataChanged,
      );
  }, [loadData, t]);

  if (!data && !error) {
    return <HomeSkeleton />;
  }

  if (!data) {
    return (
      <div className={styles.home} role="alert">
        <p>{error}</p>
        <button
          onClick={() => setRetry((current) => current + 1)}
          type="button"
        >
          {t("home.retry")}
        </button>
      </div>
    );
  }

  return (
    <HomeDashboard
      initialData={data}
      initialNow={data.now}
      lastTestAt={data.lastTestAt}
      key={`${data.goalActive}-${data.today}-${data.goal}-${data.pendingGoal}`}
    />
  );
}

function HomeDashboard({
  initialData,
  initialNow,
  lastTestAt,
}: HomeScreenProps) {
  const { locale, t } = useI18n();
  const requestId = useRef(0);
  const [now, setNow] = useState(initialNow);
  const lastStudyDay = useRef(getDateKey(new Date(initialNow)));
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Word[]>([]);
  const [createdWords, setCreatedWords] = useState<Word[]>([]);
  const [searchResultCount, setSearchResultCount] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const dailyGoalReached =
    initialData.goalActive && initialData.today >= initialData.goal;
  const maxGoalReached = dailyGoalReached && initialData.today >= maxDailyGoal;
  const canUseUnlimited = initialData.unlimitedWords && maxGoalReached;
  const studyDay = initialData.days[initialData.days.length - 1].date;
  const [unlimitedDay, setUnlimitedDay] = useState(() =>
    window.localStorage.getItem(unlimitedDayKey),
  );
  const unlimitedActive = canUseUnlimited && unlimitedDay === studyDay;
  const [isPremiumOpen, setIsPremiumOpen] = useState(false);
  const [selectedGoal, setSelectedGoal] = useState<number | null>(() => {
    if (unlimitedActive) return unlimitedGoal;
    return initialData.goalActive ? initialData.goal : null;
  });
  const [isEnablingGoal, setIsEnablingGoal] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      const day = getDateKey(new Date(timestamp));
      if (lastStudyDay.current === day) return;
      lastStudyDay.current = day;
      notifyAccountDataChanged();
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const normalizedQuery = query.trim();

    if (!normalizedQuery) {
      return;
    }

    const currentRequestId = ++requestId.current;
    const timeoutId = window.setTimeout(() => {
      void requestApiJson(
        `/api/words?query=${encodeURIComponent(normalizedQuery)}&limit=50`,
        wordsPageResponseSchema,
        { cache: "no-store" },
      )
        .then((result) => {
          if (currentRequestId !== requestId.current) {
            return;
          }

          setSearchResults(result.words);
          setSearchResultCount(result.total);
        })
        .catch(() => {
          if (currentRequestId === requestId.current) {
            setError(t("home.words.searchFailed"));
          }
        })
        .finally(() => {
          if (currentRequestId === requestId.current) {
            setIsSearching(false);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
      requestId.current += 1;
    };
  }, [query, t]);

  async function handleDelete(id: string) {
    setDeletingId(id);
    setError("");

    try {
      const response = await fetch(`/api/words/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Unable to delete word.");
      }

      setCreatedWords((currentWords) =>
        currentWords.filter((word) => word.id !== id),
      );

      if (query.trim()) {
        setSearchResults((currentWords) =>
          currentWords.filter((word) => word.id !== id),
        );
        setSearchResultCount((count) => Math.max(0, count - 1));
      }

      notifyAccountDataChanged();
    } catch {
      setError(t("home.words.removeFailed"));
    } finally {
      setDeletingId(null);
    }
  }

  function handleCreated(word: Word) {
    setCreatedWords((currentWords) =>
      [word, ...currentWords.filter((item) => item.id !== word.id)].slice(
        0,
        10,
      ),
    );
    setIsSheetOpen(false);
    setQuery("");
    notifyAccountDataChanged();
  }

  async function handleEnableGoal() {
    if (selectedGoal === null || isEnablingGoal) {
      return;
    }

    if (selectedGoal === unlimitedGoal) {
      window.localStorage.setItem(unlimitedDayKey, studyDay);
      setUnlimitedDay(studyDay);
      return;
    }

    setIsEnablingGoal(true);
    setError("");

    try {
      const response = await fetch("/api/home/daily-goal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: selectedGoal }),
      });

      if (!response.ok) {
        setError(t("home.goal.enableError"));
        return;
      }

      notifyAccountDataChanged();
    } catch {
      setError(t("home.goal.dailyEnableError"));
    } finally {
      setIsEnablingGoal(false);
    }
  }

  const dailyGoalLocked =
    initialData.goalActive && initialData.today < initialData.goal;
  const testLockReason = getTestLockReason(
    {
      goal: initialData.latestCompletedGoal,
      unlimitedTests: initialData.unlimitedTests,
      cooldownBypass: initialData.cooldownBypass,
      todayWords: initialData.today,
      wordCount: initialData.total,
      lastTestAt,
    },
    now,
  );
  const testCooldownRemaining = getTestCooldownRemaining(lastTestAt, now);
  const testHint =
    testLockReason === "words"
      ? t("home.test.addWords")
      : testLockReason === "goal"
        ? initialData.goalActive
          ? t("home.test.completeGoal", {
              today: initialData.today,
              goal: initialData.goal,
            })
          : t("home.test.setGoal")
        : testLockReason === "cooldown"
          ? t("home.test.cooldown", {
              time: formatTestCountdown(testCooldownRemaining),
            })
          : "";
  const progressGoal = initialData.goalActive
    ? initialData.goal
    : (selectedGoal ?? 5);
  const chartGoal = progressGoal;
  const progressPercent = Math.min(
    100,
    Math.round((initialData.today / progressGoal) * 100),
  );
  // A set goal locks every option until it is done; then only bigger goals stay open.
  const isGoalOptionDisabled = (goal: number) =>
    isEnablingGoal ||
    dailyGoalLocked ||
    (dailyGoalReached && goal <= initialData.today);
  const canEnableGoal =
    selectedGoal !== null &&
    !isGoalOptionDisabled(selectedGoal) &&
    !unlimitedActive &&
    (initialData.goalActive ||
      selectedGoal !== initialData.latestCompletedGoal);
  const goalMessage = dailyGoalLocked
    ? t("home.goal.active", {
        goal: initialData.goal,
        remaining: initialData.goal - initialData.today,
      })
    : unlimitedActive
      ? t("home.goal.unlimitedActive")
      : canUseUnlimited
        ? t("home.goal.unlimitedReady")
        : dailyGoalReached
          ? t("home.greeting.goalReached")
          : t("home.goal.choose");
  const addWordLabel = !initialData.goalActive
    ? t("home.add.defineGoal")
    : !dailyGoalReached || unlimitedActive
      ? t("home.add.word")
      : canUseUnlimited
        ? t("home.add.enableUnlimited")
        : maxGoalReached
          ? t("home.add.goalReachedMax")
          : t("home.add.chooseGoal");
  // After reaching today's goal, a bigger one reopens today instead of waiting a day.
  const raisesTodayGoal =
    dailyGoalReached &&
    selectedGoal !== null &&
    selectedGoal > initialData.today;
  const visibleWords = query.trim()
    ? searchResults
    : [
        ...createdWords,
        ...initialData.recentWords.filter(
          (word) => !createdWords.some((created) => created.id === word.id),
        ),
      ].slice(0, 10);
  const resultCount = query.trim() ? searchResultCount : initialData.total;
  const listEmptyMessage = query.trim()
    ? t("home.words.noneFound")
    : t("home.words.noneYet");
  const greeting =
    initialData.greetingPeriod === "morning"
      ? t("home.greeting.morning")
      : initialData.greetingPeriod === "afternoon"
        ? t("home.greeting.afternoon")
        : t("home.greeting.evening");
  const chartScale = Math.max(
    1,
    ...initialData.days.map((day) => day.count),
    ...initialData.days.slice(0, 6).map((day) => day.goal),
  );
  const chartDays = initialData.days.map((day, index) => {
    const goal = index === initialData.days.length - 1 ? chartGoal : day.goal;

    return { ...day, goal, hit: day.count >= goal };
  });

  return (
    <div className={styles.home}>
      <p className={styles.greeting}>
        {initialData.goalReached
          ? t("home.greeting.goalReached")
          : `${greeting}! `}
        {!initialData.goalReached && t("home.greeting.prompt")}
      </p>

      <ReferralBanner />

      <section aria-label={t("home.summary.aria")} className={styles.hero}>
        <small>{t("home.summary.label")}</small>
        <div className={styles.total}>
          <strong>{initialData.total}</strong>
          <span>{t("home.summary.total")}</span>
        </div>
        <div className={styles.progressTrack}>
          <div
            className={styles.progressFill}
            style={{
              width: `${Math.max(progressPercent, initialData.today ? 6 : 0)}%`,
            }}
          />
        </div>
        <div className={styles.progressCaption}>
          <span>
            {t("home.evolution.dayGoal", {
              count: initialData.today,
              goal: progressGoal,
            })}
          </span>
          <span>{progressPercent}%</span>
        </div>
        <div className={styles.stats}>
          <div>
            <strong>{initialData.today}</strong>
            <span>{t("home.summary.today")}</span>
          </div>
          <div>
            <strong>{initialData.streak}</strong>
            <span>{t("home.summary.streak")}</span>
          </div>
          <div>
            <strong>{initialData.week}</strong>
            <span>{t("home.summary.week")}</span>
          </div>
        </div>
      </section>

      <div className={styles.testRow}>
        {testLockReason === null ? (
          <a className={styles.testButton} href="/teste">
            {t("home.test.start")}
          </a>
        ) : (
          <button className={styles.testButton} disabled type="button">
            {t("home.test.start")}
          </button>
        )}
      </div>
      {testHint && <p className={styles.testHint}>{testHint}</p>}
      {testLockReason === "cooldown" && <RewardedTestButton />}

      <section aria-labelledby="goal-title" className={styles.section}>
        <h2 id="goal-title">{t("home.goal.title")}</h2>
        <div className={styles.card}>
          <p className={styles.goalPrompt}>{t("home.goal.prompt")}</p>
          <p>
            {initialData.dailyRewardXp > 0
              ? t("home.goal.rewardEarned", { xp: initialData.dailyRewardXp })
              : t("home.goal.reward", {
                  xp: getDailyGoalReward(progressGoal),
                })}
          </p>
          <div className={styles.goalOptions}>
            {dailyGoals.map((goal) => {
              return (
                <button
                  aria-pressed={selectedGoal === goal}
                  className={`${styles.goalOption} ${
                    selectedGoal === goal ? styles.selectedGoal : ""
                  } ${
                    dailyGoalReached && goal === initialData.goal
                      ? styles.completedGoal
                      : ""
                  }`}
                  disabled={isGoalOptionDisabled(goal)}
                  key={goal}
                  onClick={() => setSelectedGoal(goal)}
                  type="button"
                >
                  {goal}
                </button>
              );
            })}
            {initialData.unlimitedWords ? (
              <button
                aria-label={
                  canUseUnlimited
                    ? t("home.goal.unlimited")
                    : t("home.goal.unlimitedLocked", { goal: maxDailyGoal })
                }
                aria-pressed={selectedGoal === unlimitedGoal}
                className={`${styles.goalOption} ${
                  selectedGoal === unlimitedGoal ? styles.selectedGoal : ""
                }`}
                disabled={!canUseUnlimited}
                onClick={() => setSelectedGoal(unlimitedGoal)}
                type="button"
              >
                <InfinityIcon aria-hidden="true" />
              </button>
            ) : (
              <div className={styles.premiumOption}>
                {/* Looks disabled but still answers the tap, to present Premium. */}
                <button
                  aria-haspopup="dialog"
                  aria-label={t("home.goal.unlimitedPremium")}
                  className={`${styles.goalOption} ${styles.premiumGoal}`}
                  onClick={() => setIsPremiumOpen(true)}
                  type="button"
                >
                  <InfinityIcon aria-hidden="true" />
                </button>
                <small aria-hidden="true">{t("billing.badge")}</small>
              </div>
            )}
          </div>
          <button
            className={styles.enableGoal}
            disabled={!canEnableGoal || isEnablingGoal}
            onClick={() => void handleEnableGoal()}
            type="button"
          >
            {isEnablingGoal
              ? t("home.goal.enabling")
              : initialData.goalActive && !raisesTodayGoal
                ? t("home.goal.schedule")
                : t("home.goal.enable")}
          </button>
          <p aria-live="polite" className={styles.goalMessage}>
            {initialData.pendingGoal
              ? t("home.goal.scheduled", { goal: initialData.pendingGoal })
              : goalMessage}
          </p>
          {initialData.pendingGoal && (
            <p className={styles.goalMessage}>{t("home.goal.tomorrow")}</p>
          )}
        </div>
      </section>

      <section aria-labelledby="evolution-title" className={styles.section}>
        <h2 id="evolution-title">{t("home.evolution.title")}</h2>
        <div className={`${styles.card} ${styles.chart}`}>
          {chartDays.map((day, index) => {
            const date = new Date(`${day.date}T12:00:00`);
            const weekday = new Intl.DateTimeFormat(
              locale === "en" ? "en-US" : "pt-BR",
              {
                weekday: "narrow",
              },
            ).format(date);
            const isToday = index === chartDays.length - 1;
            const height = isToday
              ? Math.min(100, Math.round((day.count / day.goal) * 100))
              : Math.round((day.count / chartScale) * 100);

            return (
              <div className={styles.chartColumn} key={day.date}>
                <div
                  className={`${styles.flameCount} ${
                    day.hit ? "" : styles.inactiveFlame
                  }`}
                >
                  <span aria-hidden="true">🔥</span>
                  <strong>{day.count}</strong>
                </div>
                <div className={styles.barTrack}>
                  <div
                    className={[
                      styles.bar,
                      day.hit ? styles.hitBar : "",
                      isToday ? styles.today : "",
                    ].join(" ")}
                    style={{ height: `${height}%` }}
                    title={
                      isToday
                        ? t("home.evolution.dayGoal", {
                            count: day.count,
                            goal: day.goal,
                          })
                        : t("home.evolution.dayCount", { count: day.count })
                    }
                  />
                </div>
                <small>{weekday}</small>
              </div>
            );
          })}
        </div>
      </section>

      <GamesHomeCard />

      <section
        aria-labelledby="words-title"
        className={`${styles.section} ${styles.wordSection}`}
      >
        <div className={styles.sectionHeading}>
          <h2 id="words-title">
            {query.trim() ? t("home.words.results") : t("home.words.recent")}
          </h2>
          <span>
            {resultCount === 1
              ? t("common.countWord", { count: resultCount })
              : t("common.countWords", { count: resultCount })}
          </span>
        </div>

        <label
          aria-label={t("home.words.searchPlaceholder")}
          className={styles.search}
          htmlFor="word-search"
        >
          <Search aria-hidden="true" />
          <input
            autoComplete="off"
            id="word-search"
            maxLength={80}
            onChange={(event) => {
              const nextQuery = event.target.value;
              setQuery(nextQuery);
              setIsSearching(Boolean(nextQuery.trim()));
              setError("");
            }}
            placeholder={t("home.words.searchPlaceholder")}
            value={query}
          />
        </label>

        {error && (
          <p aria-live="polite" className={styles.error}>
            {error}
          </p>
        )}

        <div aria-busy={isSearching} className={styles.card}>
          {isSearching ? (
            <WordListSkeleton />
          ) : (
            <WordList
              deletingId={deletingId}
              emptyMessage={listEmptyMessage}
              onDelete={handleDelete}
              words={visibleWords}
            />
          )}
        </div>

        {!query.trim() &&
          initialData.total > initialData.recentWords.length && (
            <Link className={styles.moreWords} href="/palavras">
              {t("home.words.more")}
            </Link>
          )}
      </section>

      <div className={styles.fab}>
        <button
          aria-label={t("home.add.aria")}
          disabled={
            !initialData.goalActive || (dailyGoalReached && !unlimitedActive)
          }
          onClick={() => setIsSheetOpen(true)}
          type="button"
        >
          {addWordLabel}
        </button>
      </div>
      {isPremiumOpen && !initialData.unlimitedWords && (
        <PremiumDialog onClose={() => setIsPremiumOpen(false)} />
      )}
      {isSheetOpen && (
        <WordFormSheet
          onClose={() => setIsSheetOpen(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
