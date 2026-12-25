"use client";
import Link from "next/link";
import {
  hasPremiumAccess,
  requiresSubscriptionManagement,
  subscriptionManagementUrl,
} from "../domain/subscription";
import { useI18n } from "@/shared/i18n/locale-provider";
import { getIntlLocale } from "@/shared/i18n/config";
import { useSubscription } from "./use-subscription";
import styles from "./subscription-card.module.css";

export function SubscriptionCard() {
  const { t, locale } = useI18n();
  const { status, product, supported, message, loading, busy, act, retry } =
    useSubscription();
  const premium = status?.entitlements.adsDisabled ?? false;
  const needsManagement = requiresSubscriptionManagement(
    status?.subscription?.state,
  );
  const expiresAt = status?.subscription?.expiresAt;
  const playPremium = hasPremiumAccess(
    status?.subscription
      ? {
          state: status.subscription.state,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
        }
      : null,
  );
  const referralEndsAt = status?.referralPremiumEndsAt;
  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString(getIntlLocale(locale));
  const summary = playPremium
    ? t("billing.active")
    : referralEndsAt
      ? t("billing.referralActive", { date: formatDate(referralEndsAt) })
      : t("billing.description");
  return (
    <section
      aria-labelledby="subscription-heading"
      className={styles.card}
      aria-busy={loading || busy}
    >
      <h2 id="subscription-heading">{t("billing.title")}</h2>
      <p>{summary}</p>
      {needsManagement && <p role="status">{t("billing.needsManagement")}</p>}
      <ul>
        <li>{t("billing.noAds")}</li>
        <li>{t("billing.unlimitedTests")}</li>
        <li>{t("billing.unlimitedWords")}</li>
      </ul>
      {playPremium && expiresAt && (
        <p>{t("billing.validUntil", { date: formatDate(expiresAt) })}</p>
      )}
      {status?.subscription && (
        <a className={styles.primary} href={subscriptionManagementUrl}>
          {t("billing.manage")}
        </a>
      )}
      {!loading && !premium && !supported && <p>{t("billing.androidOnly")}</p>}
      {!loading && !premium && supported && !status?.available && (
        <p>{t("billing.unavailable")}</p>
      )}
      {!premium && !needsManagement && product && status?.available && (
        <>
          <p className={styles.price}>
            {product.formattedPrice}{" "}
            <small>
              {product.currencyCode} / {t("billing.month")}
            </small>
          </p>
          <p className={styles.terms}>{t("billing.renewal")}</p>
          <button
            type="button"
            className={styles.primary}
            disabled={busy || loading}
            onClick={() => void act("purchase")}
          >
            {busy
              ? t("billing.wait")
              : t("billing.subscribe", { price: product.formattedPrice })}
          </button>
        </>
      )}
      {supported && (
        <button
          type="button"
          disabled={busy || loading}
          onClick={() => void act("restorePurchases")}
        >
          {t("billing.restore")}
        </button>
      )}
      {message && <p role="status">{message}</p>}
      {!loading && !product && !premium && !needsManagement && (
        <button type="button" disabled={busy} onClick={retry}>
          {t("common.retry")}
        </button>
      )}
      <p className={styles.terms}>
        <Link href="/termos">{t("billing.terms")}</Link> ·{" "}
        <Link href="/privacidade">{t("billing.privacy")}</Link>
      </p>
      {playPremium && (
        <p className={styles.terms}>
          {t("billing.deletionNotice")}{" "}
          <a href={subscriptionManagementUrl}>{t("billing.manage")}</a>
        </p>
      )}
    </section>
  );
}
