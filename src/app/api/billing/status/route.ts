import { getSessionFromHeaders } from "@/core/auth/session";
import {
  billingFailure,
  getBillingStatus,
} from "@/features/billing/infrastructure/billing-service";

export async function GET(request: Request) {
  const session = await getSessionFromHeaders(request.headers);
  if (!session)
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  try {
    return Response.json(await getBillingStatus(session.user.id), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return billingFailure(error);
  }
}
