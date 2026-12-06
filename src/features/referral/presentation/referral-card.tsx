"use client";

import { Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { getIntlLocale } from "@/shared/i18n/config";
import { useI18n } from "@/shared/i18n/locale-provider";
import { requestApiJson } from "@/shared/lib/api-client";
import {
  referralLinkSchema,
  referralStatusSchema,
  type ReferralStatus,
} from "../application/referral-api.schema";
import { shareReferralLink } from "./share-referral-link";
import styles from "./referral-card.module.css";

export function requestReferralLink() {
  return requestApiJson("/api/referral/link", referralLinkSchema, {
    method: "POST",
    cache: "no-store",
  });
}

export function ReferralCard() {
  const { locale, t } = useI18n();
  const [status, setStatus] = useState<ReferralStatus | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    requestApiJson("/api/referral", referralStatusSchema, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(setStatus)
      .catch(() => {
        if (!controller.signal.aborted) setMessage(t("referral.loadFailed"));
      });
    return () => controller.abort();
  }, [reload, t]);

  async function invite() {
    setBusy(true);
    setMessage("");
    try {
      const link = await requestReferralLink();
      const result = await shareReferralLink(link, t("referral.shareText"));
      if (result === "copied") setMessage(t("referral.copied"));
      setReload((count) => count + 1);
    } catch {
      setMessage(t("referral.failed"));
    } finally {
      setBusy(false);
    }
  }

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString(getIntlLocale(locale));

  return (
    <section aria-labelledby="referral-heading" className={styles.card}>
      <h2 id="referral-heading">{t("referral.title")}</h2>
      <p>{t("referral.description")}</p>
      {status?.premiumEndsAt && (
        <p className={styles.highlight}>
          {t("referral.premiumUntil", {
            date: formatDate(status.premiumEndsAt),
          })}
        </p>
      )}
      {status?.hasReferred && (
        <div className={styles.stats}>
          <div>
            <strong>{status.convertedCount}</strong>
            <span>{t("referral.converted")}</span>
          </div>
          <div>
            <strong>{status.pendingCount}</strong>
            <span>{t("referral.pending")}</span>
          </div>
        </div>
      )}
      {status?.link && (
        <p className={styles.note}>
          {t("referral.linkValid", { date: formatDate(status.link.expiresAt) })}
        </p>
      )}
      <button
        className={styles.share}
        disabled={busy}
        onClick={() => void invite()}
        type="button"
      >
        <Share2 aria-hidden="true" size={18} />
        {busy ? t("referral.sharing") : t("referral.share")}
      </button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
