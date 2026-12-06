"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  billingStatusSchema,
  type BillingStatus,
} from "../application/billing-api.schema";
import {
  isPlayBillingSupported,
  requestPlayBilling,
  type PlayProduct,
} from "../infrastructure/browser-play-billing";
import {
  hasPremiumAccess,
  requiresSubscriptionManagement,
  subscriptionManagementUrl,
} from "../domain/subscription";
import {
  notifyAccountDataChanged,
  requestApiJson,
} from "@/shared/lib/api-client";
import { useI18n } from "@/shared/i18n/locale-provider";
import { getIntlLocale } from "@/shared/i18n/config";
import styles from "./subscription-card.module.css";

function fetchStatus(signal?: AbortSignal) {
  return requestApiJson("/api/billing/status", billingStatusSchema, {
    cache: "no-store",
    signal,
  });
}

export function SubscriptionCard() {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [product, setProduct] = useState<PlayProduct | null>(null);
  const [supported, setSupported] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  const applyStatus = useCallback(
    async (data: BillingStatus) => {
      setStatus(data);
      const native = isPlayBillingSupported();
      setSupported(native);
      if (
        data.available &&
        native &&
        !data.entitlements.adsDisabled &&
        !requiresSubscriptionManagement(data.subscription?.state)
      ) {
        const response = await requestPlayBilling("requestProduct");
        if (response.type === "product") setProduct(response.data);
        else setMessage(t("billing.productUnavailable"));
      }
    },
    [t],
  );

  async function load() {
    try {
      await applyStatus(await fetchStatus());
    } catch {
      setMessage(t("billing.failed"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void fetchStatus(controller.signal)
      .then(applyStatus)
      .catch(() => {
        if (!controller.signal.aborted) setMessage(t("billing.failed"));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [applyStatus, t]);

  async function act(action: "purchase" | "restorePurchases") {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await requestPlayBilling(action);
      if (result.type === "error") {
        setMessage(
          t(
            result.data.code === "account_mismatch"
              ? "billing.accountMismatch"
              : "billing.failed",
          ),
        );
        return;
      }
      if (result.type === "pending") {
        setMessage(t("billing.pending"));
        return;
      }
      if (result.type === "cancelled") return;
      await load();
      notifyAccountDataChanged();
    } catch {
      setMessage(t("billing.failed"));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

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
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setMessage("");
            setLoading(true);
            void load();
          }}
        >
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
