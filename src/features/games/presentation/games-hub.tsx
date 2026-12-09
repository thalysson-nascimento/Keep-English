"use client";

import { ArrowLeft, Star, Trophy } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/shared/i18n/locale-provider";
import { games } from "../domain/game-catalog";
import { getGameTitleKey, getWordImage } from "./game-text";
import { useGamesStatus } from "./use-games-status";
import styles from "./games.module.css";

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
      <Link className={styles.back} href="/">
        <ArrowLeft aria-hidden="true" size={18} />
        {t("games.back")}
      </Link>
      <h1 className={styles.heading}>{t("games.title")}</h1>
      <p className={styles.subtitle}>{t("games.subtitle")}</p>

      <div className={styles.stats}>
        <div className={styles.stat}>
          <Trophy aria-hidden="true" size={22} />
          <strong>{status?.correctWords ?? "–"}</strong>
          <span>{t("games.correctWords")}</span>
        </div>
        <div className={styles.stat}>
          <Star aria-hidden="true" size={22} />
          <strong>{status ? totalStars : "–"}</strong>
          <span>{t("games.stars")}</span>
        </div>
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
        {games.map((game, index) => {
          const levels = status?.games.find(
            (entry) => entry.id === game.id,
          )?.levels;
          const done = levels?.filter((level) => level.bestStars === 3).length;
          return (
            <Link
              className={styles.gameCard}
              data-tone={index % 3}
              href={`/jogos/${game.id}`}
              key={game.id}
            >
              <Image
                alt=""
                className={styles.gameArt}
                height={120}
                src={getWordImage(game.id, game.cover)}
                unoptimized
                width={120}
              />
              <strong>{t(getGameTitleKey(game.id))}</strong>
              <span className={styles.levelDots} aria-hidden="true">
                {Array.from({ length: 5 }, (_, dot) => (
                  <i
                    data-done={levels?.[dot]?.bestStars === 3 || undefined}
                    key={dot}
                  />
                ))}
              </span>
              <span className={styles.gameMeta}>
                {t("games.levelsDone", { done: done ?? 0, total: 5 })}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
