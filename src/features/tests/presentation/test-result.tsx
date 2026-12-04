"use client";

import Image from "next/image";
import { Check, RotateCw, Target, X, Zap } from "lucide-react";
import { useI18n } from "@/shared/i18n/locale-provider";
import type { ExamCompletion } from "../application/study-exam-repository";
import { RewardedTestButton } from "./rewarded-test-button";
import styles from "./test-result.module.css";

export function TestResult({
  result,
  unlimitedTests,
}: {
  result: ExamCompletion;
  unlimitedTests: boolean;
}) {
  const { locale, t } = useI18n();
  const percentage = Math.floor((result.score / result.total) * 1000) / 10;
  const performance = ["practice", "good", "veryGood", "excellent"] as const;
  const rating = performance[result.stars];
  const finish = () => window.location.replace("/testes");
  const retry = () =>
    window.location.replace(
      `/teste?retry=${encodeURIComponent(result.examId)}`,
    );

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <button type="button" onClick={finish} aria-label={t("result.close")}>
          <X size={28} />
        </button>
        <h1>{t("result.title")}</h1>
        <span />
      </header>
      <main className={styles.content}>
        <div
          className={styles.stars}
          role="img"
          aria-label={t("result.stars", { count: result.stars })}
        >
          {[0, 1, 2].map((index) => (
            <div
              className={`${styles.star} ${index === 1 ? styles.centerStar : ""}`}
              style={{ animationDelay: `${180 + index * 220}ms` }}
              key={index}
            >
              <Image
                src={`/images/rewards/star-${index < result.stars ? "earned" : "empty"}.svg`}
                alt=""
                width={160}
                height={160}
                priority
              />
            </div>
          ))}
          {result.stars > 0 && (
            <Image
              className={styles.sparkles}
              src="/images/rewards/star-sparkles.svg"
              alt=""
              width={260}
              height={200}
            />
          )}
        </div>
        <h2>{t(`result.${rating}.title`)}</h2>
        <p className={styles.message}>{t(`result.${rating}.message`)}</p>
        <section className={styles.xpCard} aria-label={t("result.experience")}>
          <strong className={styles.xp}>
            <Zap fill="#FFCC41" stroke="#C58A16" size={30} /> +{result.earnedXp}{" "}
            XP
          </strong>
          <h3>{t("result.experience")}</h3>
          <p>{t("result.stars", { count: result.stars })}</p>
          {result.attempts > 1 && (
            <small>{t("result.best", { count: result.bestStars })}</small>
          )}
          {result.earnedXp === 0 && result.bestStars > 0 && (
            <small>{t("result.alreadyEarned")}</small>
          )}
        </section>
        <div className={styles.stats}>
          <div>
            <Target size={28} />
            <strong>
              {new Intl.NumberFormat(locale, {
                maximumFractionDigits: 1,
              }).format(percentage)}
              %
            </strong>
            <span>{t("result.accuracy")}</span>
          </div>
          <div>
            <Check className={styles.correct} size={28} />
            <strong>
              {result.score}/{result.total}
            </strong>
            <span>{t("test.correct")}</span>
          </div>
          <div>
            <X className={styles.incorrect} size={28} />
            <strong>{result.total - result.score}</strong>
            <span>{t("test.incorrect")}</span>
          </div>
        </div>
        <section className={styles.reward}>
          <div className={styles.rewardHeading}>
            <h3>{t("result.reward")}</h3>
            <strong>
              {t("result.rewardValue", {
                earned: result.rewardedXp,
                max: result.maxXp,
              })}
            </strong>
          </div>
          <div
            className={styles.track}
            role="progressbar"
            aria-label={t("result.reward")}
            aria-valuemin={0}
            aria-valuemax={result.maxXp}
            aria-valuenow={result.rewardedXp}
          >
            <div
              className={styles.fill}
              style={{ width: `${(result.rewardedXp / result.maxXp) * 100}%` }}
            />
          </div>
          <p>
            {result.bestStars === 3
              ? t("result.maximum")
              : t("result.reachMaximum")}
          </p>
        </section>
      </main>
      <footer className={styles.actions}>
        <button className={styles.continue} onClick={finish} type="button">
          {t("test.continue")}
        </button>
        {result.score < result.total &&
          (unlimitedTests ? (
            <button className={styles.retry} onClick={retry} type="button">
              <RotateCw size={22} />
              {t("result.retry")}
            </button>
          ) : (
            <RewardedTestButton
              onGranted={retry}
              label={t("result.retry")}
              className={styles.retry}
              icon={<RotateCw size={22} />}
            />
          ))}
      </footer>
    </div>
  );
}
