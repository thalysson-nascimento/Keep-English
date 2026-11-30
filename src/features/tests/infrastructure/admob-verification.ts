import "server-only";

import { verify } from "node:crypto";
import { z } from "zod";

const keysSchema = z.object({
  keys: z.array(z.object({ keyId: z.number().int(), pem: z.string() })),
});
const rewardSchema = z.object({
  custom_data: z.union([z.string().uuid(), z.literal("")]).optional(),
  transaction_id: z.string().min(1).max(256),
  ad_unit: z.string().min(1).max(128),
  reward_amount: z.coerce.number().positive(),
  timestamp: z.coerce.number().int().positive(),
});

export function isAllowedAdmobRewardUnit(
  adUnit: string,
  configuredUnit: string,
): boolean {
  // SSV sends the numeric unit ID; configuration uses the full SDK ad unit ID.
  const match = /^ca-app-pub-\d{16}\/(\d+)$/.exec(configuredUnit);
  if (!match) return false;
  return adUnit === configuredUnit || adUnit === match[1];
}

export async function getAdmobPublicKey(keyId: number): Promise<string | null> {
  const response = await fetch(
    "https://www.gstatic.com/admob/reward/verifier-keys.json",
    {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) throw new Error("AdMob verification keys unavailable.");
  const keys = keysSchema.parse(await response.json());
  return keys.keys.find((key) => key.keyId === keyId)?.pem ?? null;
}

function decodeQueryComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function rejectCallback(reason: string): null {
  // Only fixed diagnostic codes; never log callback URLs or account data.
  console.warn("AdMob SSV verification rejected.", { reason });
  return null;
}

export async function verifyAdmobCallback(
  rawQuery: string,
  getPublicKey: (keyId: number) => Promise<string | null> = getAdmobPublicKey,
) {
  if (rawQuery.length > 8192) return rejectCallback("query_too_long");
  // Preserve parameter order and split on raw delimiters before decoding.
  const parts = /^(.*)&signature=([^&]+)&key_id=(\d+)$/.exec(rawQuery);
  if (!parts) return rejectCallback("invalid_query_format");
  const [, signedContent, encodedSignature, keyId] = parts;
  const signature = decodeQueryComponent(encodedSignature);
  const decodedContent = decodeQueryComponent(signedContent);
  if (
    !signature ||
    !/^[A-Za-z0-9_-]+={0,2}$/.test(signature) ||
    decodedContent === null
  )
    return rejectCallback("invalid_encoding");
  const params = new URLSearchParams(signedContent);
  if (
    params.has("signature") ||
    params.has("key_id") ||
    [...params.keys()].length !== new Set(params.keys()).size
  )
    return rejectCallback("ambiguous_parameters");
  const parsed = rewardSchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return rejectCallback("invalid_payload");
  const key = await getPublicKey(Number(keyId));
  if (!key) return rejectCallback("unknown_key");
  // Google's reference verifier uses URI.getQuery(), which decodes percent
  // escapes but keeps literal '+'. Also support signatures over raw query bytes.
  const candidates = new Set([signedContent, decodedContent]);
  const valid = [...candidates].some((content) =>
    verify(
      "sha256",
      Buffer.from(content, "utf8"),
      key,
      Buffer.from(signature, "base64url"),
    ),
  );
  if (!valid) return rejectCallback("invalid_signature");
  // Read values from the original query exactly once, never from decoded
  // delimiters, so encoded metadata cannot introduce authorization fields.
  return parsed.data;
}
