"use client";

import { Gift, Plus, Share2, Sparkles, Star, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/shared/i18n/locale-provider";
import { requestApiJson } from "@/shared/lib/api-client";
import { referralStatusSchema } from "../application/referral-api.schema";
import { shouldShowReferralBanner } from "../domain/referral";
import { requestReferralLink } from "./referral-card";
import { shareReferralLink } from "./share-referral-link";
import styles from "./referral-banner.module.css";

const seenAtKey = "referral-banner-seen-at";

function readSeenAt(): number | null {
  const value = Number(window.localStorage.getItem(seenAtKey));
  return Number.isFinite(value) && value > 0 ? value : null;
}

function markSeen() {
  window.localStorage.setItem(seenAtKey, String(Date.now()));
}

export function ReferralBanner() {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const now = Date.now();
    const lastSeenAt = readSeenAt();
    // Skip the request entirely while the weekly window is still closed.
    if (lastSeenAt !== null && now - lastSeenAt < 7 * 86_400_000) return;
    const controller = new AbortController();
    requestApiJson("/api/referral", referralStatusSchema, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((status) => {
        const show = shouldShowReferralBanner({ ...status, lastSeenAt, now });
        if (!show) return;
        markSeen();
        setVisible(true);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  async function invite() {
    setBusy(true);
    setMessage("");
    try {
      const link = await requestReferralLink();
      const result = await shareReferralLink(link, t("referral.shareText"));
      if (result === "copied") setMessage(t("referral.copied"));
    } catch {
      setMessage(t("referral.failed"));
    } finally {
      setBusy(false);
    }
  }

  if (!visible) return null;

  return (
    <section aria-label={t("referral.banner.aria")} className={styles.banner}>
      <span aria-hidden="true" className={styles.circleTop} />
      <span aria-hidden="true" className={styles.circleBottom} />
      <Sparkles aria-hidden="true" className={styles.sparkle} size={14} />
      <Star aria-hidden="true" className={styles.star} size={11} />

      <header className={styles.header}>
        <span className={styles.badge}>
          <Gift aria-hidden="true" size={15} />
          {t("referral.banner.badge")}
        </span>
        <button
          aria-label={t("referral.banner.close")}
          className={styles.close}
          onClick={() => setVisible(false)}
          type="button"
        >
          <X aria-hidden="true" size={17} />
        </button>
      </header>

      <div className={styles.body}>
        <p className={styles.text}>{t("referral.banner.text")}</p>
        <div className={styles.ticket}>
          <strong>{t("referral.banner.ticketDays")}</strong>
          <span>{t("referral.banner.ticketLabel")}</span>
        </div>
      </div>

      <footer className={styles.footer}>
        <span aria-hidden="true" className={styles.friend}>
          <Plus size={14} />
        </span>
        <button
          className={styles.cta}
          disabled={busy}
          onClick={() => void invite()}
          type="button"
        >
          <Share2 aria-hidden="true" size={16} />
          {busy ? t("referral.sharing") : t("referral.banner.cta")}
        </button>
      </footer>
      {message && (
        <p className={styles.message} role="status">
          {message}
        </p>
      )}
    </section>
  );
}
