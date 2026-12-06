import { getSessionFromHeaders } from "@/core/auth/session";
import { getReferralStatus } from "@/features/referral/infrastructure/referral-service";

export async function GET(request: Request) {
  const session = await getSessionFromHeaders(request.headers);
  if (!session)
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  return Response.json(await getReferralStatus(session.user.id), {
    headers: { "Cache-Control": "no-store" },
  });
}
