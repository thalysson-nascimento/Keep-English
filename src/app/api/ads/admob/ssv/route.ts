import {
  isAllowedAdmobRewardUnit,
  verifyAdmobCallback,
} from "@/features/tests/infrastructure/admob-verification";
import { confirmReward } from "@/features/tests/infrastructure/rewarded-test-access";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reward = await verifyAdmobCallback(url.search.slice(1));
  if (!reward) return new Response("Invalid signature", { status: 403 });
  const now = new Date();
  if (Math.abs(now.getTime() - reward.timestamp) > 30 * 60 * 1000) {
    console.warn("AdMob SSV callback rejected.", { reason: "expired_reward" });
    return new Response("Expired reward", { status: 400 });
  }
  // The console checks URL connectivity with sample ad data. A valid Google
  // signature without a reward request never authorizes access or touches the DB.
  if (!reward.custom_data) {
    console.info("AdMob SSV URL verification acknowledged without a reward.");
    return new Response("OK: no reward requested");
  }
  const allowedUnit = process.env.ADMOB_REWARDED_AD_UNIT_ID;
  // Fail closed until the actual production ad unit is configured.
  if (!allowedUnit)
    return new Response("Ad unit is not configured", { status: 503 });
  if (!isAllowedAdmobRewardUnit(reward.ad_unit, allowedUnit)) {
    console.warn("AdMob SSV callback rejected.", { reason: "invalid_ad_unit" });
    return new Response("Invalid ad unit", { status: 403 });
  }
  const accepted = await confirmReward(
    reward.custom_data,
    reward.transaction_id,
    now,
  );
  return new Response(accepted ? "OK" : "Reward expired or missing", {
    status: accepted ? 200 : 410,
  });
}
