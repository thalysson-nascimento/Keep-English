"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  billingStatusSchema,
  type BillingStatus,
} from "../application/billing-api.schema";
import {
  isPlayBillingSupported,
  requestPlayBilling,
  type PlayProduct,
} from "../infrastructure/browser-play-billing";
import { requiresSubscriptionManagement } from "../domain/subscription";
import {
  notifyAccountDataChanged,
  requestApiJson,
} from "@/shared/lib/api-client";
import { useI18n } from "@/shared/i18n/locale-provider";

function fetchStatus(signal?: AbortSignal) {
  return requestApiJson("/api/billing/status", billingStatusSchema, {
    cache: "no-store",
    signal,
  });
}

/** Status, price and purchase on Google Play. The server decides who is Premium. */
export function useSubscription() {
  const { t } = useI18n();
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

  function retry() {
    setMessage("");
    setLoading(true);
    void load();
  }

  return { status, product, supported, message, loading, busy, act, retry };
}
