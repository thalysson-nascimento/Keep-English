import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  attachReferral,
  getOrCreateReferralLink,
  getReferralSummary,
} from "../src/features/referral/infrastructure/prisma-referral-repository";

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
