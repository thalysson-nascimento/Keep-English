import { getSessionFromHeaders } from "@/core/auth/session";
import { getShareableReferralLink } from "@/features/referral/infrastructure/referral-service";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "Invalid origin." }, { status: 403 });
  const session = await getSessionFromHeaders(request.headers);
  if (!session)
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  return Response.json(await getShareableReferralLink(session.user.id), {
    headers: { "Cache-Control": "no-store" },
  });
}
