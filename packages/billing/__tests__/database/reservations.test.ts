import { randomUUID } from "node:crypto";
import { errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { balance, createBillingDatabase, createOrganization, record, release, reserve, settle, type Organization } from "../testing/billing-database";

const NO_DATA_FOUND = "P0002";
const INVALID_PARAMETER = "22023";
const NOT_NULL_VIOLATION = "23502";
const FOREIGN_KEY_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";
const CHECK_VIOLATION = "23514";

let database: TestDatabase;
let migrator: pg.Client;
let organization: Organization;
let organizationId: string;

beforeAll(async () => {
  database = await createBillingDatabase();
  migrator = await database.connect("migrator");
});
afterAll(() => database?.drop());

/** 100 credits a month and `stop`. */
beforeEach(async () => {
  organization = await createOrganization(migrator);
  organizationId = organization.organizationId;
});

async function readReservations(): Promise<unknown[]> {
  const { rows } = await migrator.query(
    `select operation_key, workspace_id, user_id, feature, credits, extract(epoch from expires_at - created_at)::int as valid_seconds
      from public.usage_reservations where tenant_id = $1 order by operation_key`,
    [organizationId],
  );
  return rows;
}

async function readLedger(): Promise<unknown[]> {
  const { rows } = await migrator.query(
    `select operation_key, workspace_id, user_id, feature, credits, prepaid_credits, cost_micros, details
      from public.usage_ledger where tenant_id = $1 order by operation_key`,
    [organizationId],
  );
  return rows;
}

/** As if the process of the operation died long ago. */
async function expire(key: string): Promise<void> {
  const { rowCount } = await migrator.query(
    "update public.usage_reservations set expires_at = now() - interval '1 second' where tenant_id = $1 and operation_key = $2",
    [organizationId, key],
  );
  expect(rowCount).toBe(1);
}

describe("reserve_usage", () => {
  it("holds the credits for the time that was asked for", async () => {
    await reserve(migrator, organization, { key: "a", credits: 30, feature: "voice", validSeconds: 90 });
    await reserve(migrator, organization, { key: "b", credits: 5, workspaceId: null, userId: null });
    const { workspaceId, userId } = organization;
    expect(await readReservations()).toEqual([
      { operation_key: "a", workspace_id: workspaceId, user_id: userId, feature: "voice", credits: "30", valid_seconds: 90 },
      { operation_key: "b", workspace_id: null, user_id: null, feature: "text", credits: "5", valid_seconds: 600 },
    ]);
    expect(await balance(migrator, organizationId)).toMatchObject({ usedCredits: 0, reservedCredits: 35, creditsLeft: 65 });
    expect(await readLedger()).toEqual([]);
  });

  it("goes to the last credit, and then refuses, writes nothing and says what is left", async () => {
    expect(await reserve(migrator, organization, { key: "a", credits: 60 })).toEqual({ isReserved: true, creditsLeft: 40 });
    expect(await reserve(migrator, organization, { key: "b", credits: 41 })).toEqual({ isReserved: false, creditsLeft: 40 });
    expect(await reserve(migrator, organization, { key: "c", credits: 40 })).toEqual({ isReserved: true, creditsLeft: 0 });
    expect(await reserve(migrator, organization, { key: "d", credits: 1 })).toEqual({ isReserved: false, creditsLeft: 0 });
    expect(await readReservations()).toMatchObject([{ operation_key: "a" }, { operation_key: "c" }]);
    expect(await readLedger()).toEqual([]);
  });

  it("accepts a key again after a refusal and after a release", async () => {
    expect(await reserve(migrator, organization, { key: "a", credits: 101 })).toEqual({ isReserved: false, creditsLeft: 100 });
    expect(await reserve(migrator, organization, { key: "a", credits: 100 })).toEqual({ isReserved: true, creditsLeft: 0 });
    await release(migrator, organizationId, "a");
    expect(await reserve(migrator, organization, { key: "a", credits: 70 })).toEqual({ isReserved: true, creditsLeft: 30 });
  });

  it("only warns with warn: it goes above the limit, and the credits left stay at 0", async () => {
    await migrator.query("select public.set_billing_account($1, null, 'warn')", [organizationId]);
    expect(await reserve(migrator, organization, { key: "a", credits: 150 })).toEqual({ isReserved: true, creditsLeft: 0 });
    expect(await reserve(migrator, organization, { key: "b", credits: 10 })).toEqual({ isReserved: true, creditsLeft: 0 });
    expect(await balance(migrator, organizationId)).toMatchObject({ reservedCredits: 160, creditsLeft: 0 });
    expect(await settle(migrator, organizationId, { key: "a", credits: 150 })).toBe(0);
    expect(await reserve(migrator, organization, { key: "c", credits: 1 })).toEqual({ isReserved: true, creditsLeft: 0 });
  });

  describe("refuses", () => {
    interface Values {
      key: string | null;
      workspaceId: string;
      userId: string;
      feature: string | null;
      credits: number | null;
      validSeconds: number | null;
    }

    const call = (part: Partial<Values>): Promise<unknown> => {
      const { workspaceId, userId } = organization;
      const values = { key: "a", workspaceId, userId, feature: "text", credits: 1, validSeconds: 600, ...part };
      return migrator.query("select * from public.reserve_usage($1, $2, $3, $4, $5, $6, $7)", [
        organizationId,
        values.key,
        values.workspaceId,
        values.userId,
        values.feature,
        values.credits,
        values.validSeconds,
      ]);
    };

    it.each<[string, Partial<Values>, string]>([
      ["0 credits", { credits: 0 }, CHECK_VIOLATION],
      ["negative credits", { credits: -1 }, CHECK_VIOLATION],
      ["missing credits", { credits: null }, NOT_NULL_VIOLATION],
      ["a missing key", { key: null }, NOT_NULL_VIOLATION],
      ["a missing feature", { feature: null }, NOT_NULL_VIOLATION],
      ["an unknown workspace", { workspaceId: randomUUID() }, FOREIGN_KEY_VIOLATION],
      ["an unknown person", { userId: randomUUID() }, FOREIGN_KEY_VIOLATION],
      ["0 seconds", { validSeconds: 0 }, INVALID_PARAMETER],
      ["more than a day", { validSeconds: 86_401 }, INVALID_PARAMETER],
      ["a missing time", { validSeconds: null }, INVALID_PARAMETER],
    ])("%s, and writes nothing", async (_name, part, code) => {
      expect(await errorCode(call(part))).toBe(code);
      expect(await readReservations()).toEqual([]);
    });

    it("a workspace of another organization", async () => {
      const { workspaceId } = await createOrganization(migrator);
      expect(await errorCode(call({ workspaceId }))).toBe(FOREIGN_KEY_VIOLATION);
      expect(await readReservations()).toEqual([]);
    });

    it("no time from 1 second to 1 day", async () => {
      await call({ key: "shortest", validSeconds: 1 });
      await call({ key: "longest", validSeconds: 86_400 });
      expect(await readReservations()).toMatchObject([{ valid_seconds: 86_400 }, { valid_seconds: 1 }]);
    });
  });
});

describe("settle_usage", () => {
  it.each([
    ["less", 30, 70],
    ["the same", 40, 60],
    ["more", 70, 30],
    ["0", 0, 100],
  ])("books %s credits and deletes the reservation", async (_name, credits, left) => {
    await reserve(migrator, organization, { key: "a", credits: 40, feature: "voice" });
    expect(await settle(migrator, organizationId, { key: "a", credits, costMicros: 29_001, details: { seconds: 4 } })).toBe(left);
    expect(await readLedger()).toEqual([
      {
        operation_key: "a",
        workspace_id: organization.workspaceId,
        user_id: organization.userId,
        feature: "voice",
        credits: String(credits),
        prepaid_credits: "0",
        cost_micros: "29001",
        details: { seconds: 4 },
      },
    ]);
    expect(await readReservations()).toEqual([]);
  });

  it("keeps the first numbers when it is called again", async () => {
    await reserve(migrator, organization, { key: "a", credits: 40 });
    await settle(migrator, organizationId, { key: "a", credits: 30, costMicros: 5, details: { model: "small" } });
    const before = await readLedger();
    expect(await settle(migrator, organizationId, { key: "a", credits: 30, costMicros: 5 })).toBe(70);
    expect(await settle(migrator, organizationId, { key: "a", credits: 90, costMicros: 6, details: { model: "large" } })).toBe(70);
    expect(await readLedger()).toEqual(before);
  });

  it("fails without a reservation, and after a release", async () => {
    const call = settle(migrator, organizationId, { key: "a", credits: 1 });
    await expect(call).rejects.toMatchObject({ code: NO_DATA_FOUND, message: "There is no reservation for this operation." });
    await reserve(migrator, organization, { key: "a", credits: 1 });
    await release(migrator, organizationId, "a");
    expect(await errorCode(settle(migrator, organizationId, { key: "a", credits: 1 }))).toBe(NO_DATA_FOUND);
    expect(await readLedger()).toEqual([]);
  });

  it("books more than was reserved in full, also above the limit, and only the next reservation is refused", async () => {
    await reserve(migrator, organization, { key: "a", credits: 40 });
    await reserve(migrator, organization, { key: "b", credits: 30 });
    await reserve(migrator, organization, { key: "c", credits: 20 });
    expect(await settle(migrator, organizationId, { key: "a", credits: 150 })).toBe(0);
    expect(await reserve(migrator, organization, { key: "d", credits: 1 })).toEqual({ isReserved: false, creditsLeft: 0 });
    expect(await settle(migrator, organizationId, { key: "b", credits: 30 })).toBe(0);
    expect(await settle(migrator, organizationId, { key: "c", credits: 25 })).toBe(0);
    expect(await readLedger()).toMatchObject([
      { operation_key: "a", credits: "150", prepaid_credits: "0" },
      { operation_key: "b", credits: "30", prepaid_credits: "0" },
      { operation_key: "c", credits: "25", prepaid_credits: "0" },
    ]);
    expect(await balance(migrator, organizationId)).toMatchObject({ usedCredits: 205, reservedCredits: 0, creditsLeft: 0 });
  });
});

describe("a reservation of an operation that is in the ledger", () => {
  it("ends when record_usage books the operation", async () => {
    await reserve(migrator, organization, { key: "a", credits: 50 });
    await reserve(migrator, organization, { key: "b", credits: 10 });
    expect(await record(migrator, organization, { key: "a", credits: 50 })).toBe(40);
    expect(await settle(migrator, organizationId, { key: "a", credits: 50 })).toBe(40);
    expect(await balance(migrator, organizationId)).toMatchObject({ usedCredits: 50, reservedCredits: 10 });
    expect(await readReservations()).toMatchObject([{ operation_key: "b" }]);
  });

  it.each([
    ["settle_usage", () => settle(migrator, organizationId, { key: "a", credits: 50 })],
    ["record_usage", () => record(migrator, organization, { key: "a", credits: 50 })],
  ])("ends with the next %s, and the ledger stays", async (_name, call) => {
    await record(migrator, organization, { key: "a", credits: 40 });
    // No function leaves such a row. It would hold the credits a second time.
    await migrator.query(
      `insert into public.usage_reservations (tenant_id, operation_key, feature, credits, expires_at)
        values ($1, 'a', 'text', 50, now() + interval '1 hour')`,
      [organizationId],
    );
    expect(await call()).toBe(60);
    expect(await readReservations()).toEqual([]);
    expect(await readLedger()).toMatchObject([{ operation_key: "a", credits: "40" }]);
  });
});

describe("release_usage", () => {
  it("gives the credits back, and changes nothing when it is called again", async () => {
    await reserve(migrator, organization, { key: "a", credits: 40 });
    await reserve(migrator, organization, { key: "b", credits: 10 });
    for (let call = 0; call < 2; call += 1) {
      await release(migrator, organizationId, "a");
      expect(await balance(migrator, organizationId)).toMatchObject({ usedCredits: 0, reservedCredits: 10, creditsLeft: 90 });
    }
    expect(await readReservations()).toMatchObject([{ operation_key: "b" }]);
    expect(await readLedger()).toEqual([]);
  });

  it("changes nothing for an unknown organization", async () => {
    expect(await errorCode(release(migrator, randomUUID(), "a"))).toBeNull();
  });

  it("changes nothing after the operation was settled", async () => {
    await reserve(migrator, organization, { key: "a", credits: 40 });
    await settle(migrator, organizationId, { key: "a", credits: 40 });
    await release(migrator, organizationId, "a");
    expect(await readLedger()).toMatchObject([{ operation_key: "a", credits: "40" }]);
  });
});

it("never touches the reservation of another organization with the same key", async () => {
  const other = await createOrganization(migrator);
  await reserve(migrator, organization, { key: "same", credits: 40 });
  expect(await errorCode(settle(migrator, other.organizationId, { key: "same", credits: 1 }))).toBe(NO_DATA_FOUND);
  await release(migrator, other.organizationId, "same");
  expect(await reserve(migrator, other, { key: "same", credits: 90 })).toEqual({ isReserved: true, creditsLeft: 10 });
  expect(await settle(migrator, other.organizationId, { key: "same", credits: 90 })).toBe(10);
  expect(await readReservations()).toMatchObject([{ operation_key: "same", credits: "40" }]);
  expect(await readLedger()).toEqual([]);
});

describe("an expired reservation", () => {
  it("holds no credits any more, without a change of any row", async () => {
    await reserve(migrator, organization, { key: "a", credits: 80, validSeconds: 1 });
    await migrator.query("select pg_sleep(1.1)");
    expect(await balance(migrator, organizationId)).toMatchObject({ reservedCredits: 0, creditsLeft: 100 });
    expect(await reserve(migrator, organization, { key: "b", credits: 100 })).toEqual({ isReserved: true, creditsLeft: 0 });
    expect(await readReservations()).toMatchObject([{ operation_key: "a" }, { operation_key: "b" }]);
  });

  it("holds none from the moment of its end", async () => {
    await reserve(migrator, organization, { key: "a", credits: 80 });
    // now() stands still in a transaction, so the end is exactly now.
    await migrator.query("begin");
    await migrator.query("update public.usage_reservations set expires_at = now() where tenant_id = $1", [organizationId]);
    const atTheEnd = await balance(migrator, organizationId);
    await migrator.query("rollback");
    expect(atTheEnd).toMatchObject({ reservedCredits: 0, creditsLeft: 100 });
  });

  it("can still be settled, also when another operation has used the credits since", async () => {
    await reserve(migrator, organization, { key: "late", credits: 80 });
    await expire("late");
    expect(await record(migrator, organization, { key: "next", credits: 90 })).toBe(10);
    expect(await settle(migrator, organizationId, { key: "late", credits: 80 })).toBe(0);
    expect(await readLedger()).toMatchObject([
      { operation_key: "late", credits: "80" },
      { operation_key: "next", credits: "90" },
    ]);
    expect(await readReservations()).toEqual([]);
  });

  it("keeps its key until it is released", async () => {
    await reserve(migrator, organization, { key: "a", credits: 80 });
    await expire("a");
    expect(await errorCode(reserve(migrator, organization, { key: "a", credits: 80 }))).toBe(UNIQUE_VIOLATION);
    await release(migrator, organizationId, "a");
    expect(await reserve(migrator, organization, { key: "a", credits: 80 })).toEqual({ isReserved: true, creditsLeft: 20 });
  });
});
