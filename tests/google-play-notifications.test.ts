import assert from "node:assert/strict";
import test from "node:test";
import {
  LoginTicket,
  OAuth2Client,
  type VerifyIdTokenOptions,
} from "google-auth-library";
import { verifyGooglePlayNotification } from "../src/features/billing/infrastructure/google-play";
import { POST as receiveNotification } from "../src/app/api/billing/google-play/notifications/route";

test("Pub/Sub requires a verified Google identity, the configured audience and service-account email", async (context) => {
  const audience =
    "https://keep-english.vercel.app/api/billing/google-play/notifications";
  const email = "billing-push@example.iam.gserviceaccount.com";
  const originalAudience = process.env.GOOGLE_PLAY_RTDN_AUDIENCE;
  const originalEmail = process.env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL;
  process.env.GOOGLE_PLAY_RTDN_AUDIENCE = audience;
  process.env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL = email;
  context.after(() => {
    if (originalAudience === undefined)
      delete process.env.GOOGLE_PLAY_RTDN_AUDIENCE;
    else process.env.GOOGLE_PLAY_RTDN_AUDIENCE = originalAudience;
    if (originalEmail === undefined)
      delete process.env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL;
    else process.env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL = originalEmail;
  });
  let claimEmail = email;
  let emailVerified = true;
  let signed = true;
  context.mock.method(
    OAuth2Client.prototype,
    "verifyIdToken",
    async (options: VerifyIdTokenOptions) => {
      assert.equal(options.audience, audience);
      assert.equal(options.idToken, "test-google-token");
      if (!signed) throw new Error("Invalid token signature");
      return new LoginTicket("test-envelope", {
        iss: "https://accounts.google.com",
        aud: audience,
        sub: "test-push-account",
        iat: 1,
        exp: 9999999999,
        email: claimEmail,
        email_verified: emailVerified,
      });
    },
  );
  const headers = new Headers({ Authorization: "Bearer test-google-token" });
  assert.equal(await verifyGooglePlayNotification(new Headers()), false);
  assert.equal(await verifyGooglePlayNotification(headers), true);
  claimEmail = "different@example.iam.gserviceaccount.com";
  assert.equal(await verifyGooglePlayNotification(headers), false);
  claimEmail = email;
  emailVerified = false;
  assert.equal(await verifyGooglePlayNotification(headers), false);
  emailVerified = true;
  const body = JSON.stringify({
    message: {
      messageId: "test-message",
      data: Buffer.from(
        JSON.stringify({
          packageName: "com.keepenglish.app",
          testNotification: { version: "1.0" },
        }),
      ).toString("base64"),
    },
  });
  assert.equal(
    (await receiveNotification(new Request(audience, { method: "POST", body })))
      .status,
    401,
  );
  assert.equal(
    (
      await receiveNotification(
        new Request(audience, { method: "POST", headers, body }),
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await receiveNotification(
        new Request(audience, { method: "POST", headers, body: "invalid" }),
      )
    ).status,
    400,
  );
  signed = false;
  assert.equal(await verifyGooglePlayNotification(headers), false);
  assert.equal(
    (
      await receiveNotification(
        new Request(audience, { method: "POST", headers, body }),
      )
    ).status,
    401,
  );
});
