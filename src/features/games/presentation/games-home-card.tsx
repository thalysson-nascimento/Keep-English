"use client";

import { Gamepad2, Sparkles, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/shared/i18n/locale-provider";
import { getWordImage } from "./game-text";
import styles from "./games-home-card.module.css";

const floating = [
  ["fruits", "strawberry"],
  ["animals", "cat"],
  ["airport", "airplane"],
] as const;

export function GamesHomeCard() {
  const { t } = useI18n();

  return (
    <Link
      aria-label={t("games.card.aria")}
      className={styles.card}
      href="/jogos"
    >
      <span aria-hidden="true" className={styles.orb} />
      <Sparkles aria-hidden="true" className={styles.sparkle} size={16} />
      <Star aria-hidden="true" className={styles.star} size={12} />
      <div className={styles.text}>
        <span className={styles.badge}>
          <Gamepad2 aria-hidden="true" size={14} />
          {t("games.card.badge")}
        </span>
        <strong className={styles.title}>{t("games.card.title")}</strong>
        <span className={styles.description}>{t("games.card.text")}</span>
        <span className={styles.cta}>{t("games.card.cta")}</span>
      </div>
      <div aria-hidden="true" className={styles.art}>
        {floating.map(([gameId, wordId]) => (
          <Image
            alt=""
            className={styles.tile}
            height={72}
            key={wordId}
            src={getWordImage(gameId, wordId)}
            unoptimized
            width={72}
          />
        ))}
      </div>
    </Link>
  );
}
