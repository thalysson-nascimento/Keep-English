"use client";

import { useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import { useI18n } from "@/shared/i18n/locale-provider";
import {
  notifyAccountDataChanged,
  requestApiJson,
} from "@/shared/lib/api-client";
import {
  isRewardedAdSupported,
  showRewardedAd,
} from "@/features/tests/infrastructure/browser-rewarded-ad";
import styles from "./rewarded-test-button.module.css";

const requestSchema = z.object({
  requestId: z.string().uuid(),
  granted: z.boolean(),
});
const statusSchema = z.object({ status: z.enum(["granted", "pending"]) });

async function waitForVerification(requestId: string): Promise<boolean> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const result = await requestApiJson(
      `/api/tests/reward?requestId=${encodeURIComponent(requestId)}`,
      statusSchema,
      { cache: "no-store" },
    );
    if (result.status === "granted") return true;
    await new Promise((resolve) => window.setTimeout(resolve, 2000));
  }
  return false;
}

export function RewardedTestButton({
  onGranted,
  label,
  className,
  icon,
}: {
  onGranted?: () => void;
  label?: string;
  className?: string;
  icon?: ReactNode;
}) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const [isWatching, setIsWatching] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isGranted, setIsGranted] = useState(false);
  const [error, setError] = useState("");

  async function watch() {
    if (busy.current) return;
    if (!isRewardedAdSupported()) {
      setError(t("test.reward.unavailable"));
      return;
    }
    busy.current = true;
    setIsWatching(true);
    setError("");
    try {
      const request = await requestApiJson("/api/tests/reward", requestSchema, {
        method: "POST",
      });
      if (!request.granted) {
        const earned = await showRewardedAd(request.requestId);
        if (!earned) {
          setError(t("test.reward.incomplete"));
          return;
        }
        dialog.current?.close();
        if (!(await waitForVerification(request.requestId))) {
          setError(t("test.reward.pending"));
          return;
        }
      }
      dialog.current?.close();
      setIsGranted(true);
      // Refresh access from the server; a native reward alone cannot unlock tests.
      notifyAccountDataChanged();
      onGranted?.();
    } catch {
      setError(t("test.reward.failed"));
    } finally {
      busy.current = false;
      setIsWatching(false);
    }
  }

  if (isGranted) return null;

  return (
    <>
      <button
        className={className ?? styles.trigger}
        disabled={isWatching}
        type="button"
        onClick={() => {
          setError("");
          dialog.current?.showModal();
          setIsDialogOpen(true);
        }}
      >
        {icon}
        {isWatching ? t("test.reward.wait") : (label ?? t("test.reward.open"))}
      </button>
      {!isDialogOpen && error && <p role="alert">{error}</p>}
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label={t("test.reward.title")}
        onClose={() => setIsDialogOpen(false)}
        onCancel={(event) => {
          if (busy.current) event.preventDefault();
        }}
      >
        <h2>{t("test.reward.title")}</h2>
        <p>{t("test.reward.description")}</p>
        {error && <p role="alert">{error}</p>}
        <div className={styles.actions} aria-busy={isWatching}>
          <button
            autoFocus
            disabled={isWatching}
            onClick={() => dialog.current?.close()}
            type="button"
          >
            {t("common.cancel")}
          </button>
          <button
            disabled={isWatching}
            className={styles.watch}
            onClick={() => void watch()}
            type="button"
          >
            {isWatching ? t("test.reward.wait") : t("test.reward.watch")}
          </button>
        </div>
      </dialog>
    </>
  );
}
