"use client";

import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/shared/i18n/locale-provider";
import { games } from "../domain/game-catalog";
import { GamesBackButton } from "./games-back-button";
import { getCoverImage, getGameTitleKey } from "./game-text";
import { useGamesStatus } from "./use-games-status";
import styles from "./games-hub.module.css";

// Four-point sparkle used around the covers and on the stat cards.
function Sparkle({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24">
      <path d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z" />
    </svg>
  );
}

function StatCard({
  image,
  label,
  tone,
  value,
}: {
  image: string;
  label: string;
  tone: "purple" | "orange";
  value: number | string;
}) {
  return (
    <div className={styles.stat} data-tone={tone}>
      <Image alt="" height={30} src={image} unoptimized width={30} />
      <span className={styles.statText}>
        <strong>{value}</strong>
        <span>{label}</span>
      </span>
      <span aria-hidden="true" className={styles.statArt}>
        <Image alt="" height={52} src={image} unoptimized width={52} />
        <Sparkle className={styles.statSparkleBig} />
        <Sparkle className={styles.statSparkleSmall} />
      </span>
    </div>
  );
}

export function GamesHub() {
  const { t } = useI18n();
  const { status, failed, retry } = useGamesStatus();
  const totalStars =
    status?.games.reduce(
      (sum, game) =>
        sum +
        game.levels.reduce((levels, level) => levels + level.bestStars, 0),
      0,
    ) ?? 0;

  return (
    <div className={styles.page}>
      <GamesBackButton fallback="/">{t("games.back")}</GamesBackButton>
      <h1 className={styles.heading}>{t("games.title")}</h1>
      <p className={styles.subtitle}>{t("games.subtitle")}</p>

      <div className={styles.stats}>
        <StatCard
          image={getCoverImage("trophy")}
          label={t("games.correctWords")}
          tone="purple"
          value={status?.correctWords ?? "–"}
        />
        <StatCard
          image={getCoverImage("star")}
          label={t("games.stars")}
          tone="orange"
          value={status ? totalStars : "–"}
        />
      </div>

      {failed && (
        <p className={styles.error} role="alert">
          {t("games.loadFailed")}{" "}
          <button onClick={retry} type="button">
            {t("games.retry")}
          </button>
        </p>
      )}

      <div className={styles.grid}>
        {games.map((game) => {
          const levels = status?.games.find(
            (entry) => entry.id === game.id,
          )?.levels;
          const done = levels?.filter((level) => level.bestStars === 3).length;
          return (
            <Link
              className={styles.card}
              href={`/jogos/${game.id}`}
              key={game.id}
            >
              <span aria-hidden="true" className={styles.art}>
                <span className={styles.halo} />
                <Sparkle className={styles.sparkleGold} />
                <Sparkle className={styles.sparkleBlue} />
                <Sparkle className={styles.sparklePink} />
                <Sparkle className={styles.sparkleTiny} />
                <i className={styles.dotLeft} />
                <i className={styles.dotRight} />
                <span className={styles.disc}>
                  <Image
                    alt=""
                    className={styles.cover}
                    data-fill={game.id === "airport" || undefined}
                    height={160}
                    src={getCoverImage(game.id)}
                    unoptimized
                    width={160}
                  />
                </span>
              </span>
              <strong className={styles.title}>
                {t(getGameTitleKey(game.id))}
              </strong>
              <span aria-hidden="true" className={styles.dots}>
                {Array.from({ length: 5 }, (_, dot) => (
                  <i
                    data-done={levels?.[dot]?.bestStars === 3 || undefined}
                    key={dot}
                  />
                ))}
              </span>
              <span className={styles.meta}>
                {t("games.levelsDone", { done: done ?? 0, total: 5 })}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
