"use client";

import { ArrowLeft, Lock, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/shared/i18n/locale-provider";
import { findGame } from "../domain/game-catalog";
import { levelSizes } from "../domain/game-rules";
import { getGameTitleKey, getWordImage } from "./game-text";
import { useGamesStatus } from "./use-games-status";
import styles from "./games.module.css";

export function GameLevels({ gameId }: { gameId: string }) {
  const { t } = useI18n();
  const { status, failed, retry } = useGamesStatus();
  const game = findGame(gameId);
  const levels = status?.games.find((entry) => entry.id === gameId)?.levels;
  if (!game) return null;

  return (
    <div className={styles.page}>
      <Link className={styles.back} href="/jogos">
        <ArrowLeft aria-hidden="true" size={18} />
        {t("games.title")}
      </Link>
      <header className={styles.levelsHero}>
        <Image
          alt=""
          height={96}
          src={getWordImage(game.id, game.cover)}
          unoptimized
          width={96}
        />
        <div>
          <h1 className={styles.heading}>{t(getGameTitleKey(game.id))}</h1>
          <p className={styles.subtitle}>{t("games.subtitle")}</p>
        </div>
      </header>

      {failed && (
        <p className={styles.error} role="alert">
          {t("games.loadFailed")}{" "}
          <button onClick={retry} type="button">
            {t("games.retry")}
          </button>
        </p>
      )}

      <ol className={styles.path}>
        {levelSizes.map((size, index) => {
          const level = index + 1;
          const state = levels?.[index];
          const label = `${t("games.level", { level })} · ${t("games.levelWords", { count: size })}`;
          const stars = (
            <span className={styles.nodeStars} aria-hidden="true">
              {[1, 2, 3].map((value) => (
                <Star
                  data-earned={(state?.bestStars ?? 0) >= value || undefined}
                  key={value}
                  size={16}
                />
              ))}
            </span>
          );
          return (
            <li className={styles.pathItem} data-side={index % 2} key={level}>
              {state?.unlocked ? (
                <Link
                  aria-label={`${t("games.play")}: ${label}`}
                  className={styles.node}
                  href={`/jogar/${game.id}/${level}`}
                >
                  {level}
                </Link>
              ) : (
                <span
                  aria-label={`${label}. ${t("games.locked")}`}
                  className={`${styles.node} ${styles.lockedNode}`}
                  role="img"
                >
                  <Lock aria-hidden="true" size={24} />
                </span>
              )}
              {stars}
              <span className={styles.nodeLabel}>{label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
