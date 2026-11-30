import { getSessionFromHeaders } from "@/core/auth/session";
import { verifyPurchaseSchema } from "@/features/billing/application/billing-api.schema";
import { syncSubscription } from "@/features/billing/application/sync-subscription";
import { createBillingRepository } from "@/features/billing/infrastructure/prisma-billing-repository";
import {
  createGooglePlayGateway,
  isPlayBillingConfigured,
} from "@/features/billing/infrastructure/google-play";
import {
  billingFailure,
  getBillingStatus,
} from "@/features/billing/infrastructure/billing-service";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "Invalid origin." }, { status: 403 });
  const session = await getSessionFromHeaders(request.headers);
  if (!session)
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  const body = await request.text();
  if (body.length > 8192)
    return Response.json({ error: "Invalid purchase." }, { status: 400 });
  let input: unknown;
  try {
    input = JSON.parse(body);
  } catch {
    return Response.json({ error: "Invalid purchase." }, { status: 400 });
  }
  const parsed = verifyPurchaseSchema.safeParse(input);
  if (!parsed.success)
    return Response.json({ error: "Invalid purchase." }, { status: 400 });
  if (!isPlayBillingConfigured())
    return Response.json({ error: "billing_unavailable" }, { status: 503 });
  try {
    await syncSubscription(
      { purchaseToken: parsed.data.purchaseToken, userId: session.user.id },
      createBillingRepository(),
      createGooglePlayGateway(),
    );
    return Response.json(await getBillingStatus(session.user.id), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return billingFailure(error);
  }
}
