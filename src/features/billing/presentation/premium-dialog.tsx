"use client";
import { Check, Infinity as InfinityIcon, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { useI18n } from "@/shared/i18n/locale-provider";
import {
  requiresSubscriptionManagement,
  subscriptionManagementUrl,
} from "../domain/subscription";
import { useSubscription } from "./use-subscription";
import styles from "./premium-dialog.module.css";

export function PremiumDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const { status, product, supported, message, loading, busy, act, retry } =
    useSubscription();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const needsManagement = requiresSubscriptionManagement(
    status?.subscription?.state,
  );
  const canSubscribe = Boolean(status?.available && product);
  const notice = !supported
    ? t("billing.androidOnly")
    : status && !status.available
      ? t("billing.unavailable")
      : "";

  return (
    <dialog
      aria-busy={loading || busy}
      aria-describedby={`${titleId}-description`}
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      ref={dialog}
    >
      <div className={styles.content}>
        <button
          aria-label={t("billing.dialogClose")}
          autoFocus
          className={styles.close}
          onClick={onClose}
          type="button"
        >
          <X aria-hidden="true" size={22} />
        </button>
        <span aria-hidden="true" className={styles.icon}>
          <InfinityIcon size={34} />
        </span>
        <h2 id={titleId}>{t("billing.dialogTitle")}</h2>
        <p id={`${titleId}-description`}>{t("billing.dialogDescription")}</p>
        <ul>
          {(
            [
              "billing.unlimitedWords",
              "billing.unlimitedTests",
              "billing.noAds",
            ] as const
          ).map((benefit) => (
            <li key={benefit}>
              <Check aria-hidden="true" size={18} />
              {t(benefit)}
            </li>
          ))}
        </ul>
        {needsManagement ? (
          <>
            <p role="status">{t("billing.needsManagement")}</p>
            <a className={styles.subscribe} href={subscriptionManagementUrl}>
              {t("billing.manage")}
            </a>
          </>
        ) : (
          <button
            className={styles.subscribe}
            disabled={!canSubscribe || loading || busy}
            onClick={() => void act("purchase")}
            type="button"
          >
            {busy || loading
              ? t("billing.wait")
              : product
                ? t("billing.subscribe", { price: product.formattedPrice })
                : t("billing.subscribeShort")}
          </button>
        )}
        {!loading && (message || notice) && (
          <p role="status">{message || notice}</p>
        )}
        {!loading && supported && !canSubscribe && !needsManagement && (
          <button className={styles.retry} onClick={retry} type="button">
            {t("common.retry")}
          </button>
        )}
        <p className={styles.terms}>
          {t("billing.renewal")}{" "}
          <Link href="/termos">{t("billing.terms")}</Link> ·{" "}
          <Link href="/privacidade">{t("billing.privacy")}</Link>
        </p>
      </div>
    </dialog>
  );
}
