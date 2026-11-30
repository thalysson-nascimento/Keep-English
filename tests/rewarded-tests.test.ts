import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import test from "node:test";
import { GET as verifyRewardCallback } from "../src/app/api/ads/admob/ssv/route";
import { getTestLockReason } from "../src/features/tests/domain/vocabulary-test";
import {
  isAllowedAdmobRewardUnit,
  verifyAdmobCallback,
} from "../src/features/tests/infrastructure/admob-verification";

test("AdMob SSV accepts the configured numeric unit and rejects other units", () => {
  const unit = "ca-app-pub-8691674404508428/3623110189";
  assert.equal(isAllowedAdmobRewardUnit("3623110189", unit), true);
  assert.equal(isAllowedAdmobRewardUnit(unit, unit), true);
  assert.equal(isAllowedAdmobRewardUnit("8272801631", unit), false);
  assert.equal(
    isAllowedAdmobRewardUnit("ca-app-pub-1111111111111111/3623110189", unit),
    false,
  );
  assert.equal(isAllowedAdmobRewardUnit("", unit), false);
  assert.equal(isAllowedAdmobRewardUnit("3623110189", ""), false);
  assert.equal(
    isAllowedAdmobRewardUnit("3623110189", "invalid/3623110189"),
    false,
  );
});

test("AdMob verifies the decoded-query signing used by Google's reference verifier", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const id = randomUUID();
  const data = `ad_unit=3623110189&custom_data=${id}&reward_amount=1&reward_item=Teste%20de%20ingl%C3%AAs%20%2B%20b%C3%B4nus&timestamp=${Date.now()}&transaction_id=encoded-reward`;
  // Mirrors URI.getQuery() in Google's Tink verifier; '+' remains literal.
  const signature = sign(
    "sha256",
    Buffer.from(decodeURIComponent(data)),
    privateKey,
  ).toString("base64url");
  const callback = `${data}&signature=${signature}&key_id=1`;
  const getKey = async () => pem;
  assert.equal((await verifyAdmobCallback(callback, getKey))?.custom_data, id);
  assert.equal(
    await verifyAdmobCallback(
      callback.replace("reward_amount=1", "reward_amount=2"),
      getKey,
    ),
    null,
  );
  assert.equal(
    await verifyAdmobCallback(callback.replace(id, randomUUID()), getKey),
    null,
  );
});

test("AdMob verifies URL-escaped signatures including base64url padding", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const data = `ad_unit=3623110189&reward_amount=1&timestamp=${Date.now()}&transaction_id=escaped-signature`;
  const signature = sign("sha256", Buffer.from(data), privateKey)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_");
  const encodedSignature = encodeURIComponent(signature).replace(/^M/, "%4D");
  assert.ok(
    await verifyAdmobCallback(
      `${data}&signature=${encodedSignature}&key_id=1`,
      async () => pem,
    ),
  );
});

test("escaped metadata cannot introduce reward authorization fields", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const data = `ad_unit=3623110189&reward_amount=1&reward_item=coins%26custom_data%3D${randomUUID()}&timestamp=${Date.now()}&transaction_id=metadata-test`;
  const signature = sign(
    "sha256",
    Buffer.from(decodeURIComponent(data)),
    privateKey,
  ).toString("base64url");
  const callback = `${data}&signature=${signature}&key_id=1`;
  const verified = await verifyAdmobCallback(callback, async () => pem);
  assert.ok(verified);
  assert.equal(verified.custom_data, undefined);
  assert.equal(
    await verifyAdmobCallback(callback.replace("%26", "%ZZ"), async () => pem),
    null,
  );
});

test("AdMob URL verification works without custom data and grants no test", async (context) => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
  context.mock.method(globalThis, "fetch", async () =>
    Response.json({ keys: [{ keyId: 1, pem }] }),
  );
  const originalUnit = process.env.ADMOB_REWARDED_AD_UNIT_ID;
  process.env.ADMOB_REWARDED_AD_UNIT_ID =
    "ca-app-pub-8691674404508428/3623110189";
  context.after(() => {
    if (originalUnit === undefined)
      delete process.env.ADMOB_REWARDED_AD_UNIT_ID;
    else process.env.ADMOB_REWARDED_AD_UNIT_ID = originalUnit;
  });
  function request(adUnit: string, customData = "", timestamp = Date.now()) {
    const data = `ad_unit=${adUnit}${customData}&reward_amount=1&reward_item=Test%20reward&timestamp=${timestamp}&transaction_id=url-verification`;
    const signature = sign(
      "sha256",
      Buffer.from(decodeURIComponent(data)),
      privateKey,
    ).toString("base64url");
    return new Request(
      `https://keep-english.vercel.app/api/ads/admob/ssv?${data}&signature=${signature}&key_id=1`,
    );
  }
  const response = await verifyRewardCallback(request("3623110189"));
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "OK: no reward requested");
  assert.equal(
    (await verifyRewardCallback(request("3623110189", "&custom_data="))).status,
    200,
  );
  assert.equal((await verifyRewardCallback(request("1234567890"))).status, 200);
  assert.equal(
    (
      await verifyRewardCallback(
        request("8272801631", `&custom_data=${randomUUID()}`),
      )
    ).status,
    403,
  );
  assert.equal(
    (await verifyRewardCallback(request("3623110189", "&custom_data=example")))
      .status,
    403,
  );
  assert.equal(
    (
      await verifyRewardCallback(
        request("3623110189", "", Date.now() - 31 * 60_000),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await verifyRewardCallback(
        new Request(
          "https://keep-english.vercel.app/api/ads/admob/ssv?ad_unit=3623110189",
        ),
      )
    ).status,
    403,
  );
  // No configuration or database is needed to acknowledge a signed URL probe.
  delete process.env.ADMOB_REWARDED_AD_UNIT_ID;
  assert.equal((await verifyRewardCallback(request("1234567890"))).status, 200);
  assert.equal(
    (
      await verifyRewardCallback(
        request("3623110189", `&custom_data=${randomUUID()}`),
      )
    ).status,
    503,
  );
});

test("a verified reward bypasses only the cooldown", () => {
  const access = { wordCount: 1, goal: 1, todayWords: 1, lastTestAt: 1000 };
  assert.equal(getTestLockReason(access, 2000), "cooldown");
  assert.equal(
    getTestLockReason({ ...access, cooldownBypass: true }, 2000),
    null,
  );
  assert.equal(
    getTestLockReason({ ...access, cooldownBypass: true, wordCount: 0 }, 2000),
    "words",
  );
  assert.equal(
    getTestLockReason({ ...access, cooldownBypass: true, todayWords: 0 }, 2000),
    "goal",
  );
});

test("AdMob verification rejects forged, modified and ambiguous callbacks", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const key = publicKey.export({ type: "spki", format: "pem" }).toString();
  const getKey = async (id: number) => (id === 1 ? key : null);
  const id = randomUUID();
  const data = `ad_network=5450213213286189855&ad_unit=3623110189&custom_data=${id}&reward_amount=1&reward_item=test&timestamp=${Date.now()}&transaction_id=unique-test-transaction`;
  const signature = sign("sha256", Buffer.from(data), privateKey).toString(
    "base64url",
  );
  const callback = `${data}&signature=${signature}&key_id=1`;
  const verified = await verifyAdmobCallback(callback, getKey);
  assert.equal(verified?.custom_data, id);
  assert.equal(
    isAllowedAdmobRewardUnit(
      verified?.ad_unit ?? "",
      "ca-app-pub-8691674404508428/3623110189",
    ),
    true,
  );
  assert.equal(
    await verifyAdmobCallback(
      callback.replace("ad_unit=3623110189", "ad_unit=8272801631"),
      getKey,
    ),
    null,
  );
  assert.equal(
    await verifyAdmobCallback(
      callback.replace("reward_amount=1", "reward_amount=2"),
      getKey,
    ),
    null,
  );
  assert.equal(
    await verifyAdmobCallback(callback.replace("key_id=1", "key_id=2"), getKey),
    null,
  );
  assert.equal(await verifyAdmobCallback(data, getKey), null);
  assert.equal(
    await verifyAdmobCallback(
      `${callback}&custom_data=${randomUUID()}`,
      getKey,
    ),
    null,
  );
  const duplicated = data + `&custom_data=${id}`;
  const duplicatedSignature = sign(
    "sha256",
    Buffer.from(duplicated),
    privateKey,
  ).toString("base64url");
  assert.equal(
    await verifyAdmobCallback(
      `${duplicated}&signature=${duplicatedSignature}&key_id=1`,
      getKey,
    ),
    null,
  );
});
