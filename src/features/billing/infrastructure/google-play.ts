import "server-only";
import { GoogleAuth, OAuth2Client } from "google-auth-library";
import { z } from "zod";
import {
  BillingError,
  type GooglePlayGateway,
} from "../application/billing-contracts";
import {
  androidPackageName,
  premiumBasePlanId,
  premiumProductId,
} from "../domain/subscription";

const credentialsSchema = z.object({
  client_email: z.string().email(),
  private_key: z.string().min(1),
});
const notificationConfigSchema = z.object({
  audience: z.string().trim().url().startsWith("https://"),
  email: z.string().trim().email(),
});

function getNotificationConfig() {
  const parsed = notificationConfigSchema.safeParse({
    audience: process.env.GOOGLE_PLAY_RTDN_AUDIENCE,
    email: process.env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL,
  });
  return parsed.success ? parsed.data : null;
}
const purchaseSchema = z.object({
  subscriptionState: z.string(),
  acknowledgementState: z.string(),
  linkedPurchaseToken: z.string().optional(),
  externalAccountIdentifiers: z
    .object({ obfuscatedExternalAccountId: z.string().optional() })
    .optional(),
  lineItems: z.array(
    z.object({
      productId: z.string(),
      expiryTime: z.string().datetime({ offset: true }).optional(),
      offerDetails: z.object({ basePlanId: z.string() }).optional(),
      autoRenewingPlan: z
        .object({ autoRenewEnabled: z.boolean().optional() })
        .optional(),
    }),
  ),
});

function getCredentials() {
  try {
    const parsed = credentialsSchema.safeParse(
      JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON ?? "null"),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function isPlayBillingConfigured(): boolean {
  return getCredentials() !== null && getNotificationConfig() !== null;
}

export function createGooglePlayGateway(): GooglePlayGateway {
  const credentials = getCredentials();
  if (!credentials) throw new BillingError("not_configured");
  const auth = new GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/androidpublisher"],
  });
  const baseUrl = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${androidPackageName}/purchases`;
  async function request(url: string, method: "GET" | "POST" = "GET") {
    try {
      const response = await auth.request<unknown>({
        url,
        method,
        ...(method === "POST" ? { data: {} } : {}),
        timeout: 10000,
      });
      return response.data;
    } catch (error) {
      // The provider error can include the purchase token in its request URL.
      const failure = z
        .object({ response: z.object({ status: z.number().int() }).optional() })
        .safeParse(error);
      throw new BillingError(
        "provider_unavailable",
        failure.success ? (failure.data.response?.status ?? null) : null,
      );
    }
  }
  return {
    async getPurchase(purchaseToken) {
      const parsed = purchaseSchema.safeParse(
        await request(
          `${baseUrl}/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`,
        ),
      );
      if (!parsed.success) throw new BillingError("invalid_purchase");
      const purchase = parsed.data;
      const item = purchase.lineItems.find(
        (line) =>
          line.productId === premiumProductId &&
          line.offerDetails?.basePlanId === premiumBasePlanId,
      );
      if (!item) throw new BillingError("invalid_purchase");
      return {
        accountId:
          purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId ??
          null,
        productId: item.productId,
        basePlanId: item.offerDetails?.basePlanId ?? "",
        state: purchase.subscriptionState,
        expiresAt: item.expiryTime ? new Date(item.expiryTime) : null,
        autoRenewing: item.autoRenewingPlan?.autoRenewEnabled ?? false,
        acknowledged:
          purchase.acknowledgementState ===
          "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
        linkedPurchaseToken: purchase.linkedPurchaseToken ?? null,
      };
    },
    async acknowledge(purchaseToken) {
      await request(
        `${baseUrl}/subscriptions/${premiumProductId}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`,
        "POST",
      );
    },
  };
}

const notificationAuth = new OAuth2Client();
export async function verifyGooglePlayNotification(
  headers: Headers,
): Promise<boolean> {
  const config = getNotificationConfig();
  const bearer = /^Bearer ([^\s]+)$/.exec(headers.get("authorization") ?? "");
  if (!config || !bearer) return false;
  try {
    const ticket = await notificationAuth.verifyIdToken({
      idToken: bearer[1],
      audience: config.audience,
    });
    const payload = ticket.getPayload();
    return payload?.email === config.email && payload.email_verified === true;
  } catch {
    return false;
  }
}
