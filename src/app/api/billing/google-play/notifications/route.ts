import { z } from "zod";
import { purchaseTokenSchema } from "@/features/billing/application/billing-api.schema";
import { syncSubscription } from "@/features/billing/application/sync-subscription";
import { androidPackageName } from "@/features/billing/domain/subscription";
import { createBillingRepository } from "@/features/billing/infrastructure/prisma-billing-repository";
import {
  createGooglePlayGateway,
  verifyGooglePlayNotification,
} from "@/features/billing/infrastructure/google-play";
import { billingFailure } from "@/features/billing/infrastructure/billing-service";

const envelopeSchema = z.object({
  message: z.object({
    data: z.string().min(1).max(65536),
    messageId: z.string().min(1),
  }),
});
const notificationSchema = z.object({
  packageName: z.literal(androidPackageName),
  subscriptionNotification: z
    .object({ purchaseToken: purchaseTokenSchema })
    .optional(),
  voidedPurchaseNotification: z
    .object({ purchaseToken: purchaseTokenSchema })
    .optional(),
  testNotification: z.object({ version: z.string() }).optional(),
});

export async function POST(request: Request) {
  if (!(await verifyGooglePlayNotification(request.headers)))
    return new Response("Unauthorized", { status: 401 });
  const body = await request.text();
  if (body.length > 70000)
    return new Response("Invalid notification", { status: 400 });
  let notification: z.infer<typeof notificationSchema>;
  try {
    const envelope = envelopeSchema.parse(JSON.parse(body));
    notification = notificationSchema.parse(
      JSON.parse(Buffer.from(envelope.message.data, "base64").toString("utf8")),
    );
  } catch {
    return new Response("Invalid notification", { status: 400 });
  }
  const purchase =
    notification.subscriptionNotification ??
    notification.voidedPurchaseNotification;
  if (!purchase) return new Response("OK");
  try {
    // Never grant access based on a notification type. Fetch current Google state.
    await syncSubscription(
      { purchaseToken: purchase.purchaseToken },
      createBillingRepository(),
      createGooglePlayGateway(),
    );
    return new Response("OK");
  } catch (error) {
    return billingFailure(error);
  }
}
