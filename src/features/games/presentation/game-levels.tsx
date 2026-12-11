"use client";

import { Lock, Star, Trophy } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/shared/i18n/locale-provider";
import type { GamesStatus } from "../application/games-api.schema";
import { findGame, type Game } from "../domain/game-catalog";
import { getLevelWords, levelSizes } from "../domain/game-rules";
import { GamesBackButton } from "./games-back-button";
import { getCoverImage, getGameTitleKey, getWordImage } from "./game-text";
import { useGamesStatus } from "./use-games-status";
import styles from "./games.module.css";

type LevelState = GamesStatus["games"][number]["levels"][number];

// Node centres on a 100 × 750 canvas: five rows of 150, alternating sides.
const rowHeight = 150;
const nodeX = (index: number) => (index % 2 ? 75 : 25);
const nodeY = (index: number) => index * rowHeight + 58;

function segmentPath(index: number): string {
  const [x1, y1, x2, y2] = [
    nodeX(index),
    nodeY(index),
    nodeX(index + 1),
    nodeY(index + 1),
  ];
  const middle = (y1 + y2) / 2;
  return `M${x1} ${y1} C${x1} ${middle} ${x2} ${middle} ${x2} ${y2}`;
}

// The level to play next: the first unlocked one without 3 stars.
function getCurrentLevel(levels: LevelState[] | undefined): number {
  const open = levels?.find((level) => level.unlocked && level.bestStars < 3);
  return open?.level ?? 0;
}

function StarRow({ earned }: { earned: number }) {
  return (
    <span className={styles.nodeStars} aria-hidden="true">
      {[1, 2, 3].map((value) => (
        <Star
          data-earned={earned >= value || undefined}
          key={value}
          size={15}
        />
      ))}
    </span>
  );
}

// Thumbnails of the first words of a level.
function NewWords({ game, index }: { game: Game; index: number }) {
  return (
    <span className={styles.levelWords} aria-hidden="true">
      {getLevelWords(game, index + 1)
        ?.slice(0, 3)
        .map((word) => (
          <Image
            alt=""
            height={34}
            key={word.id}
            src={getWordImage(game.id, word.id)}
            unoptimized
            width={34}
          />
        ))}
    </span>
  );
}

export function GameLevels({ gameId }: { gameId: string }) {
  const { t } = useI18n();
  const { status, failed, retry } = useGamesStatus();
  const game = findGame(gameId);
  const levels = status?.games.find((entry) => entry.id === gameId)?.levels;
  if (!game) return null;

  const stars = levels?.reduce((sum, level) => sum + level.bestStars, 0) ?? 0;
  const perfect = levels?.filter((level) => level.bestStars === 3).length ?? 0;
  const current = getCurrentLevel(levels);
  const total = levelSizes.length;

  return (
    <div className={styles.page}>
      <GamesBackButton fallback="/jogos">{t("games.title")}</GamesBackButton>
      <header className={styles.levelsHero}>
        <span className={styles.heroArt}>
          <Image
            alt=""
            height={112}
            data-fill={game.id === "airport" || undefined}
            src={getCoverImage(game.id)}
            unoptimized
            width={112}
          />
        </span>
        <div className={styles.heroText}>
          <h1>{t(getGameTitleKey(game.id))}</h1>
          <p>
            <span>
              <Star aria-hidden="true" size={15} /> {stars}/{total * 3}
            </span>
            <span>{t("games.levelsDone", { done: perfect, total })}</span>
          </p>
          <span aria-hidden="true" className={styles.heroBar}>
            <span style={{ width: `${(perfect / total) * 100}%` }} />
          </span>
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

      <div className={styles.trail}>
        <svg
          aria-hidden="true"
          className={styles.trailLine}
          preserveAspectRatio="none"
          viewBox={`0 0 100 ${rowHeight * total}`}
        >
          {levelSizes.slice(1).map((_, index) => (
            <path
              d={segmentPath(index)}
              data-done={levels?.[index + 1]?.unlocked || undefined}
              key={index}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        <ol className={styles.path}>
          {levelSizes.map((size, index) => {
            const level = index + 1;
            const state = levels?.[index];
            const earned = state?.bestStars ?? 0;
            const label = `${t("games.level", { level })} · ${t("games.levelWords", { count: size })}`;
            const nodeState = !state?.unlocked
              ? "locked"
              : earned === 3
                ? "done"
                : "open";
            return (
              <li
                className={styles.pathItem}
                data-side={index % 2}
                data-state={nodeState}
                key={level}
              >
                <span className={styles.nodeSlot}>
                  {level === current && (
                    <span aria-hidden="true" className={styles.startBubble}>
                      {t("games.start")}
                    </span>
                  )}
                  {state?.unlocked ? (
                    <Link
                      aria-label={`${t("games.play")}: ${label}`}
                      className={styles.node}
                      data-current={level === current || undefined}
                      href={`/jogar/${game.id}/${level}`}
                    >
                      {earned === 3 ? (
                        <Star aria-hidden="true" size={34} />
                      ) : (
                        level
                      )}
                    </Link>
                  ) : (
                    <span
                      aria-label={`${label}. ${t("games.locked")}`}
                      className={styles.node}
                      role="img"
                    >
                      <Lock aria-hidden="true" size={26} />
                    </span>
                  )}
                  <StarRow earned={earned} />
                </span>
                <span className={styles.levelCard}>
                  <strong>{t("games.level", { level })}</strong>
                  <small>{t("games.levelWords", { count: size })}</small>
                  <NewWords game={game} index={index} />
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <p className={styles.trophy} data-won={perfect === total || undefined}>
        <Trophy aria-hidden="true" size={30} />
        {perfect === total ? t("games.trophyWon") : t("games.trophy")}
      </p>
    </div>
  );
}
