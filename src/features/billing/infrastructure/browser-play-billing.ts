"use client";
import { z } from "zod";

declare global {
  interface Window {
    KeepEnglishBilling?: {
      getVersion: () => number;
      requestProduct: (requestId: string) => void;
      purchase: (requestId: string) => void;
      restorePurchases: (requestId: string) => void;
      refreshEntitlements: (requestId: string) => void;
    };
  }
}

const productSchema = z.object({
  formattedPrice: z.string().min(1),
  currencyCode: z.string().length(3),
  billingPeriod: z.literal("P1M"),
});
const eventSchema = z.discriminatedUnion("type", [
  z.object({
    requestId: z.string().uuid(),
    type: z.literal("product"),
    data: productSchema,
  }),
  z.object({
    requestId: z.string().uuid(),
    type: z.enum(["completed", "pending", "cancelled"]),
  }),
  z.object({
    requestId: z.string().uuid(),
    type: z.literal("error"),
    data: z.object({ code: z.string().max(100) }),
  }),
]);
export type PlayProduct = z.infer<typeof productSchema>;

export function isPlayBillingSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.KeepEnglishBilling?.getVersion?.() ?? 0) >= 1
  );
}

export function requestPlayBilling(
  action: "requestProduct" | "purchase" | "restorePurchases",
): Promise<z.infer<typeof eventSchema>> {
  return new Promise((resolve, reject) => {
    if (!isPlayBillingSupported()) {
      reject(new Error("unavailable"));
      return;
    }
    const requestId = crypto.randomUUID();
    const timeout = window.setTimeout(
      () => finish(new Error("timeout")),
      180000,
    );
    function finish(error?: Error, result?: z.infer<typeof eventSchema>) {
      window.clearTimeout(timeout);
      window.removeEventListener("keepEnglishBilling", listener);
      if (error) reject(error);
      else if (result) resolve(result);
    }
    function listener(event: Event) {
      if (!(event instanceof CustomEvent)) return;
      const parsed = eventSchema.safeParse(event.detail);
      if (!parsed.success || parsed.data.requestId !== requestId) return;
      finish(undefined, parsed.data);
    }
    window.addEventListener("keepEnglishBilling", listener);
    try {
      window.KeepEnglishBilling?.[action](requestId);
    } catch {
      finish(new Error("billing_unavailable"));
    }
  });
}
