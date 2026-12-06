import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  attachReferral,
  convertReferral,
  getOrCreateReferralLink,
  getReferralPremiumEndsAt,
  getReferralSummary,
} from "../src/features/referral/infrastructure/prisma-referral-repository";
import { getDateKey } from "../src/features/home/domain/home-date";
import { createPrismaDailyGoalsRepository } from "../src/features/home/infrastructure/prisma-daily-goals-repository";
import { createPrismaWordsRepository } from "../src/features/words/infrastructure/prisma-words-repository";

const day = 86_400_000;

async function withIsolatedDatabase(
  run: (
    prisma: PrismaClient,
    createUser: () => Promise<string>,
  ) => Promise<void>,
) {
  const connectionString =
    process.env.DATABASE_URL ?? process.env.DATABASE_URL_POOLED;
  assert.ok(connectionString);
  const schema = `keep_english_referral_${randomUUID().replaceAll("-", "")}`;
  assert.match(schema, /^keep_english_referral_[a-f0-9]{32}$/);
  const sql = new pg.Client({ connectionString });
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 4 }, { schema }),
  });
  const globals = globalThis as typeof globalThis & { prisma?: PrismaClient };
  const previous = globals.prisma;
  let schemaCreated = false;
  try {
    await sql.connect();
    await sql.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;
    await sql.query(`SET search_path TO "${schema}"`);
    const migrations = (await readdir("prisma/migrations"))
      .filter((name) => /^\d+_/.test(name))
      .sort();
    for (const name of migrations) {
      const migration = await readFile(
        `prisma/migrations/${name}/migration.sql`,
        "utf8",
      );
      await sql.query(
        migration.replace('CREATE SCHEMA IF NOT EXISTS "public";', ""),
      );
    }
    globals.prisma = prisma;
    await run(prisma, async () => {
      const id = randomUUID();
      await prisma.user.create({
        data: {
          id,
          name: "Isolated referral fixture",
          email: `${id}@example.com`,
        },
      });
      return id;
    });
  } finally {
    globals.prisma = previous;
    await prisma.$disconnect();
    if (schemaCreated) await sql.query(`DROP SCHEMA "${schema}" CASCADE`);
    await sql.end();
  }
}

test("referral links and sign-up attachment", { timeout: 300000 }, () =>
  withIsolatedDatabase(async (prisma, createUser) => {
    const now = new Date();
    const referrer = await createUser();
    const link = await getOrCreateReferralLink(referrer, now);
    assert.match(link.code, /^[A-Za-z0-9_-]{6,16}$/);
    assert.equal(link.expiresAt.getTime(), now.getTime() + 7 * day);
    assert.equal(
      (await getOrCreateReferralLink(referrer, now)).code,
      link.code,
    );
    const later = new Date(now.getTime() + 7 * day);
    const nextLink = await getOrCreateReferralLink(referrer, later);
    assert.notEqual(nextLink.code, link.code);

    assert.equal(await attachReferral(link.code, referrer, now), false);
    assert.equal(
      await attachReferral("missing-code", await createUser(), now),
      false,
    );
    assert.equal(
      await attachReferral(link.code, await createUser(), later),
      false,
    );

    const friend = await createUser();
    assert.equal(await attachReferral(link.code, friend, now), true);
    assert.equal(await attachReferral(link.code, friend, now), false);
    assert.equal(await prisma.referral.count(), 1);

    const summary = await getReferralSummary(referrer, now);
    assert.equal(summary.hasReferred, true);
    assert.equal(summary.pendingCount, 1);
    assert.equal(summary.convertedCount, 0);
    assert.equal(summary.premiumEndsAt, null);
    assert.equal(summary.link?.code, nextLink.code);
  }),
);

async function completeFirstDailyGoal(userId: string) {
  const today = getDateKey(new Date());
  await createPrismaDailyGoalsRepository(userId).save(today, 3);
  const words = createPrismaWordsRepository(userId);
  for (let i = 0; i < 3; i++) {
    await words.create(
      {
        word: `word${i}`,
        wordKey: `word${i}`,
        translation: `palavra${i}`,
        translationKey: `palavra${i}`,
        example: null,
      },
      { dateKey: today },
    );
  }
}

test(
  "first daily goal grants 7 stacking premium days",
  { timeout: 300000 },
  () =>
    withIsolatedDatabase(async (prisma, createUser) => {
      const referrer = await createUser();
      const { code } = await getOrCreateReferralLink(referrer, new Date());
      const [first, second, third] = [
        await createUser(),
        await createUser(),
        await createUser(),
      ];
      for (const friend of [first, second, third]) {
        assert.equal(await attachReferral(code, friend, new Date()), true);
      }

      const before = Date.now();
      await completeFirstDailyGoal(first);
      const endsAt = await getReferralPremiumEndsAt(referrer);
      assert.ok(endsAt);
      assert.ok(endsAt.getTime() >= before + 7 * day);
      assert.ok(endsAt.getTime() <= Date.now() + 7 * day);

      await prisma.$transaction((transaction) =>
        convertReferral(transaction, first, new Date()),
      );
      assert.equal(
        (await getReferralPremiumEndsAt(referrer))?.getTime(),
        endsAt.getTime(),
      );

      await Promise.all([
        completeFirstDailyGoal(second),
        completeFirstDailyGoal(third),
      ]);
      const periods = await prisma.referral.findMany({
        where: { referrerId: referrer },
        orderBy: { premiumStartsAt: "asc" },
        select: { premiumStartsAt: true, premiumEndsAt: true },
      });
      assert.equal(periods.length, 3);
      for (let i = 1; i < periods.length; i++) {
        assert.equal(
          periods[i].premiumStartsAt?.getTime(),
          periods[i - 1].premiumEndsAt?.getTime(),
        );
      }
      assert.equal(
        (await getReferralPremiumEndsAt(referrer))?.getTime(),
        endsAt.getTime() + 14 * day,
      );
      assert.equal(
        (await getReferralSummary(referrer, new Date())).convertedCount,
        3,
      );

      const loner = await createUser();
      await completeFirstDailyGoal(loner);
      assert.equal(await getReferralPremiumEndsAt(loner), null);
    }),
);

test(
  "referral premium unlocks entitlements while it lasts",
  { timeout: 300000 },
  () =>
    withIsolatedDatabase(async (prisma, createUser) => {
      const { getUserEntitlements, getBillingStatus } =
        await import("../src/features/billing/infrastructure/billing-service");
      const referrer = await createUser();
      assert.equal((await getUserEntitlements(referrer)).unlimitedTests, false);

      const { code } = await getOrCreateReferralLink(referrer, new Date());
      const friend = await createUser();
      await attachReferral(code, friend, new Date());
      await completeFirstDailyGoal(friend);
      assert.equal((await getUserEntitlements(referrer)).unlimitedTests, true);
      const status = await getBillingStatus(referrer);
      assert.equal(status.entitlements.adsDisabled, true);
      assert.ok(status.referralPremiumEndsAt);

      await prisma.referral.updateMany({
        where: { referrerId: referrer },
        data: { premiumEndsAt: new Date(Date.now() - 1000) },
      });
      assert.equal((await getUserEntitlements(referrer)).unlimitedTests, false);
    }),
);

test(
  "email sign-up attaches the invite cookie without blocking",
  { timeout: 300000 },
  () =>
    withIsolatedDatabase(async (prisma, createUser) => {
      process.env.BETTER_AUTH_URL ||= "http://localhost:3000";
      process.env.BETTER_AUTH_SECRET ||= randomUUID() + randomUUID();
      const { createAuth } = await import("../src/core/auth/auth");
      const auth = createAuth();
      const referrer = await createUser();
      const { code } = await getOrCreateReferralLink(referrer, new Date());
      const signUp = (email: string, cookie: string) =>
        auth.api.signUpEmail({
          body: {
            name: "Friend",
            email,
            password: "referral-pass-123",
            avatar: "🦔",
          },
          headers: new Headers({ cookie }),
        });

      const invited = await signUp(
        `${randomUUID()}@example.com`,
        `keep_referral=${code}`,
      );
      const referral = await prisma.referral.findUnique({
        where: { referredUserId: invited.user.id },
        select: { referrerId: true },
      });
      assert.equal(referral?.referrerId, referrer);

      const broken = await signUp(
        `${randomUUID()}@example.com`,
        "keep_referral=unknown-code",
      );
      assert.ok(broken.user.id);
      assert.equal(await prisma.referral.count(), 1);
    }),
);

test(
  "referral API needs a session and same-origin posts",
  { timeout: 300000 },
  () =>
    withIsolatedDatabase(async () => {
      process.env.BETTER_AUTH_URL ||= "http://localhost:3000";
      process.env.BETTER_AUTH_SECRET ||= randomUUID() + randomUUID();
      const { createAuth } = await import("../src/core/auth/auth");
      const { GET } = await import("../src/app/api/referral/route");
      const { POST } = await import("../src/app/api/referral/link/route");
      const base = process.env.BETTER_AUTH_URL;
      const statusUrl = `${base}/api/referral`;
      const linkUrl = `${base}/api/referral/link`;
      assert.equal((await GET(new Request(statusUrl))).status, 401);
      assert.equal(
        (
          await POST(
            new Request(linkUrl, { method: "POST", headers: { Origin: base } }),
          )
        ).status,
        401,
      );

      const { headers } = await createAuth().api.signUpEmail({
        body: {
          name: "Referrer",
          email: `${randomUUID()}@example.com`,
          password: "referral-pass-123",
          avatar: "🦔",
        },
        returnHeaders: true,
      });
      const cookie = (headers.get("set-cookie") ?? "").split(";")[0];
      assert.ok(cookie);

      assert.equal(
        (
          await POST(
            new Request(linkUrl, {
              method: "POST",
              headers: { cookie, Origin: "https://foreign.example" },
            }),
          )
        ).status,
        403,
      );
      const post = () =>
        POST(
          new Request(linkUrl, {
            method: "POST",
            headers: { cookie, Origin: base },
          }),
        );
      const first = await (await post()).json();
      const second = await (await post()).json();
      assert.equal(first.url, second.url);
      assert.match(first.url, /\/registro\?ref=[A-Za-z0-9_-]{6,16}$/);

      const status = await (
        await GET(new Request(statusUrl, { headers: { cookie } }))
      ).json();
      assert.equal(status.link.url, first.url);
      assert.equal(status.hasReferred, false);
      assert.equal(status.isPremium, false);
      assert.equal(status.premiumEndsAt, null);
    }),
);

test(
  "earned referral premium survives the friend deleting their account",
  { timeout: 300000 },
  () =>
    withIsolatedDatabase(async (prisma, createUser) => {
      const referrer = await createUser();
      const { code } = await getOrCreateReferralLink(referrer, new Date());
      const friend = await createUser();
      await attachReferral(code, friend, new Date());
      await completeFirstDailyGoal(friend);
      const endsAt = await getReferralPremiumEndsAt(referrer);
      assert.ok(endsAt);

      await prisma.user.delete({ where: { id: friend } });
      assert.equal(
        (await getReferralPremiumEndsAt(referrer))?.getTime(),
        endsAt.getTime(),
      );
      assert.equal(
        (await getReferralSummary(referrer, new Date())).convertedCount,
        1,
      );
    }),
);
