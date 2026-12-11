"use client";

import { Check, ChevronLeft, Lock, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/shared/i18n/locale-provider";
import type { GamesStatus } from "../application/games-api.schema";
import { findGame, type Game } from "../domain/game-catalog";
import { getLevelWords, levelSizes } from "../domain/game-rules";
import { useGoBack } from "./games-back-button";
import { getCoverImage, getGameTitleKey, getWordImage } from "./game-text";
import { useGamesStatus } from "./use-games-status";
import styles from "./games.module.css";

type LevelState = GamesStatus["games"][number]["levels"][number];
type NodeState = "done" | "current" | "locked";

// Node centres on a 100 × 750 canvas: rows of 150 that overlap the cards, alternating sides.
const rowHeight = 150;
const nodeX = (index: number) => (index % 2 ? 73 : 27);
const nodeY = (index: number) => index * rowHeight + 82;

function segmentPath(index: number): string {
  const [x1, y1, x2, y2] = [
    nodeX(index),
    nodeY(index),
    nodeX(index + 1),
    nodeY(index + 1),
  ];
  // A gentle arc bowing upwards, towards the next node's side.
  const [cx, cy] = [(x1 + x2) / 2 + (x2 - x1) * 0.12, (y1 + y2) / 2 - 24];
  return `M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`;
}

// The level to play next: the first unlocked one without 3 stars.
function getCurrentLevel(levels: LevelState[] | undefined): number {
  const open = levels?.find((level) => level.unlocked && level.bestStars < 3);
  return open?.level ?? 0;
}

function getNodeState(state: LevelState | undefined): NodeState {
  if (!state?.unlocked) return "locked";
  return state.bestStars === 3 ? "done" : "current";
}

function StarRow({ earned }: { earned: number }) {
  return (
    <span className={styles.nodeStars} aria-hidden="true">
      {[1, 2, 3].map((value) => (
        <Star
          data-earned={earned >= value || undefined}
          key={value}
          size={16}
        />
      ))}
    </span>
  );
}

// Thumbnails of the first words of a level.
function NewWords({ game, level }: { game: Game; level: number }) {
  return (
    <span className={styles.levelWords} aria-hidden="true">
      {getLevelWords(game, level)
        ?.slice(0, 2)
        .map((word) => (
          <Image
            alt=""
            height={22}
            key={word.id}
            src={getWordImage(game.id, word.id)}
            unoptimized
            width={22}
          />
        ))}
    </span>
  );
}

function Pill({ image, text }: { image: string; text: string }) {
  return (
    <span className={styles.pill}>
      <Image alt="" height={22} src={image} unoptimized width={22} />
      {text}
    </span>
  );
}

export function GameLevels({ gameId }: { gameId: string }) {
  const { t } = useI18n();
  const goBack = useGoBack("/jogos");
  const { status, failed, retry } = useGamesStatus();
  const game = findGame(gameId);
  const levels = status?.games.find((entry) => entry.id === gameId)?.levels;
  if (!game) return null;

  const total = levelSizes.length;
  const stars = levels?.reduce((sum, level) => sum + level.bestStars, 0) ?? 0;
  const perfect = levels?.filter((level) => level.bestStars === 3).length ?? 0;
  const current = getCurrentLevel(levels);
  const heroLevel = current || total;
  const heroStars = levels?.[heroLevel - 1]?.bestStars ?? 0;
  const percent = Math.round((stars / (total * 3)) * 100);
  const won = perfect === total;

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <button
          aria-label={t("games.back")}
          className={styles.backIcon}
          onClick={goBack}
          type="button"
        >
          <ChevronLeft aria-hidden="true" size={30} />
        </button>
        <h1>{t("games.title")}</h1>
        <Pill image={getCoverImage("star")} text={`${stars}/${total * 3}`} />
        <Pill image={getCoverImage("trophy")} text={`${perfect}/${total}`} />
      </header>

      <section className={styles.levelsHero}>
        <div className={styles.heroText}>
          <h2>{t("games.level", { level: heroLevel })}</h2>
          <p>{t(getGameTitleKey(game.id))}</p>
          <span aria-hidden="true" className={styles.heroBar}>
            <span style={{ width: `${(heroStars / 3) * 100}%` }} />
          </span>
        </div>
        <Image
          alt=""
          className={styles.heroArt}
          height={120}
          src={getCoverImage(game.id)}
          unoptimized
          width={120}
        />
      </section>

      <div className={styles.summary}>
        <div className={styles.progressCard}>
          <span aria-hidden="true" className={styles.progressBar}>
            <span style={{ width: `${percent}%` }} />
          </span>
          <span>{t("games.percentDone", { percent })}</span>
        </div>
        <div className={styles.trophyCard} data-won={won || undefined}>
          <Image
            alt=""
            height={40}
            src={getCoverImage("medal")}
            unoptimized
            width={40}
          />
          <span>
            <strong>
              {won ? t("games.trophyWonTitle") : t("games.trophyTitle")}
            </strong>
            <small>
              {won ? t("games.trophyWonHint") : t("games.trophyHint")}
            </small>
          </span>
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

      <div className={styles.trail}>
        <svg
          aria-hidden="true"
          className={styles.trailLine}
          preserveAspectRatio="none"
          style={{ height: rowHeight * total }}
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
            const nodeState = getNodeState(state);
            const title = t("games.level", { level });
            const label = `${title} · ${t("games.levelWords", { count: size })}`;
            return (
              <li
                className={styles.pathItem}
                data-side={index % 2}
                data-state={nodeState}
                key={level}
              >
                {level === current && (
                  <span aria-hidden="true" className={styles.startBubble}>
                    {earned > 0 || level > 1
                      ? t("games.continue")
                      : t("games.start")}
                  </span>
                )}
                {nodeState === "locked" ? (
                  <span
                    aria-label={`${label}. ${t("games.locked")}`}
                    className={styles.node}
                    role="img"
                  >
                    <Image
                      alt=""
                      height={40}
                      src={getCoverImage("lock")}
                      unoptimized
                      width={40}
                    />
                  </span>
                ) : (
                  <Link
                    aria-label={`${t("games.play")}: ${label}`}
                    className={styles.node}
                    href={`/jogar/${game.id}/${level}`}
                  >
                    {nodeState === "done" ? (
                      <Check aria-hidden="true" size={40} strokeWidth={4} />
                    ) : (
                      level
                    )}
                  </Link>
                )}
                {earned > 0 && <StarRow earned={earned} />}
                <span className={styles.levelCard}>
                  <strong>
                    {title}
                    {nodeState === "locked" && (
                      <Lock aria-hidden="true" size={15} />
                    )}
                  </strong>
                  {nodeState !== "locked" && (
                    <small>
                      <NewWords game={game} level={level} />
                      {nodeState === "done"
                        ? t("games.levelDone")
                        : t("games.play")}
                    </small>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
