import { randomUUID } from "node:crypto";
import { errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { balance, createBillingDatabase, createOrganization, grant, record, setDefaults, type Organization } from "../testing/billing-database";
import { waitForLockWaits } from "../testing/lock-waits";

const FOREIGN_KEY_VIOLATION = "23503";
const NOT_NULL_VIOLATION = "23502";
const CHECK_VIOLATION = "23514";
const INVALID_PARAMETER = "22023";
const NOT_IN_PREREQUISITE_STATE = "55000";
const CONNECTIONS = 20;

interface LedgerRow {
  tenant_id: string;
  operation_key: string;
  credits: string;
  prepaid_credits: string;
  cost_micros: string | null;
  [column: string]: unknown;
}

let database: TestDatabase;
let postgres: pg.Client;
let migrator: pg.Client;

beforeAll(async () => {
  database = await createBillingDatabase();
  postgres = await database.connect();
  migrator = await database.connect("migrator");
});
afterAll(() => database?.drop());

/** The rows of the organization. The month as text, because the client would convert it into a local time. */
async function readLedger(organizationId: string): Promise<LedgerRow[]> {
  const { rows } = await migrator.query<LedgerRow>(
    `select tenant_id, operation_key, workspace_id, user_id, feature, month::text, credits, prepaid_credits, cost_micros,
        details, created_at > now() - interval '1 minute' as is_recent
      from public.usage_ledger where tenant_id = $1 order by operation_key`,
    [organizationId],
  );
  return rows;
}

async function readMonth(): Promise<string> {
  const { rows } = await migrator.query<{ month: string }>("select to_char(now() at time zone 'UTC', 'YYYY-MM-01') as month");
  return rows[0].month;
}

describe("record_usage", () => {
  it("writes one row with all fields and returns the credits left", async () => {
    const organization = await createOrganization(migrator);
    const { organizationId, workspaceId, userId } = organization;
    const left = await record(migrator, organization, {
      key: "call-1",
      credits: 30,
      feature: "voice",
      costMicros: 29_001,
      details: { model: "small", seconds: 4 },
    });
    expect(left).toBe(70);
    expect(await readLedger(organizationId)).toEqual([
      {
        tenant_id: organizationId,
        operation_key: "call-1",
        workspace_id: workspaceId,
        user_id: userId,
        feature: "voice",
        month: await readMonth(),
        credits: "30",
        prepaid_credits: "0",
        cost_micros: "29001",
        details: { model: "small", seconds: 4 },
        is_recent: true,
      },
    ]);
  });

  it("accepts an operation without a workspace, a person, a cost and details", async () => {
    const organization = await createOrganization(migrator);
    await record(migrator, organization, { key: "a", credits: 1, workspaceId: null, userId: null, costMicros: null, details: null });
    expect(await readLedger(organization.organizationId)).toMatchObject([
      { workspace_id: null, user_id: null, cost_micros: null, details: {} },
    ]);
  });

  it("accepts a cost of 0 and 0 credits", async () => {
    const organization = await createOrganization(migrator);
    expect(await record(migrator, organization, { key: "a", credits: 0, costMicros: 0 })).toBe(100);
    expect(await readLedger(organization.organizationId)).toMatchObject([{ credits: "0", cost_micros: "0" }]);
  });

  it("changes nothing for a key that is there, also with other numbers", async () => {
    const organization = await createOrganization(migrator);
    await record(migrator, organization, { key: "a", credits: 10, costMicros: 5 });
    const before = await readLedger(organization.organizationId);
    expect(await record(migrator, organization, { key: "a", credits: 10, costMicros: 5 })).toBe(90);
    expect(await record(migrator, organization, { key: "a", credits: 80, costMicros: 6, feature: "other" })).toBe(90);
    expect(await readLedger(organization.organizationId)).toEqual(before);
  });

  it("keeps the same key of two organizations apart", async () => {
    const organizations = [await createOrganization(migrator), await createOrganization(migrator)];
    for (const [index, organization] of organizations.entries()) {
      expect(await record(migrator, organization, { key: "same", credits: 10 + index })).toBe(90 - index);
    }
    for (const [index, { organizationId }] of organizations.entries()) {
      expect(await readLedger(organizationId)).toMatchObject([{ operation_key: "same", credits: String(10 + index) }]);
    }
  });

  it.each([
    ["negative credits", { credits: -1 }, INVALID_PARAMETER],
    ["a negative cost", { costMicros: -1 }, CHECK_VIOLATION],
    ["an unknown workspace", { workspaceId: randomUUID() }, FOREIGN_KEY_VIOLATION],
    ["an unknown person", { userId: randomUUID() }, FOREIGN_KEY_VIOLATION],
  ])("refuses %s and writes nothing", async (_name, part, code) => {
    const organization = await createOrganization(migrator);
    expect(await errorCode(record(migrator, organization, { key: "a", credits: 1, ...part }))).toBe(code);
    expect(await readLedger(organization.organizationId)).toEqual([]);
  });

  it("refuses missing credits and a missing key", async () => {
    const { organizationId } = await createOrganization(migrator);
    const call = (key: string | null, credits: number | null): Promise<unknown> =>
      migrator.query("select public.record_usage($1, $2, null, null, 'text', $3, null, null)", [organizationId, key, credits]);
    expect(await errorCode(call("a", null))).toBe(INVALID_PARAMETER);
    expect(await errorCode(call(null, 1))).toBe(NOT_NULL_VIOLATION);
    expect(await readLedger(organizationId)).toEqual([]);
  });

  it("refuses a workspace of another organization", async () => {
    const [organization, other] = [await createOrganization(migrator), await createOrganization(migrator)];
    const call = record(migrator, organization, { key: "a", credits: 1, workspaceId: other.workspaceId });
    await expect(call).rejects.toMatchObject({ code: FOREIGN_KEY_VIOLATION, message: "The workspace is not in this organization." });
    expect(await readLedger(organization.organizationId)).toEqual([]);
  });

  it("refuses an unknown organization", async () => {
    const unknown = { ...(await createOrganization(migrator)), organizationId: randomUUID() };
    expect(await errorCode(record(migrator, unknown, { key: "a", credits: 1 }))).toBe(FOREIGN_KEY_VIOLATION);
  });
});

it("refuses to book without defaults, and works after they are set", async () => {
  const withoutDefaults = await createBillingDatabase({ defaults: null });
  try {
    const client = await withoutDefaults.connect("migrator");
    const organization = await createOrganization(client);
    const call = (): Promise<number> => record(client, organization, { key: "a", credits: 1 });
    await expect(call()).rejects.toMatchObject({
      code: NOT_IN_PREREQUISITE_STATE,
      message: expect.stringContaining("Call set_billing_defaults"),
    });
    await setDefaults(client, 3, "warn");
    expect(await call()).toBe(2);
  } finally {
    await withoutDefaults.drop();
  }
});

describe.each([
  ["an organization that used nothing yet", false],
  ["an organization with a billing row", true],
])("20 connections at once for %s", (_name, hasBillingRow) => {
  let clients: pg.Client[];
  let organization: Organization;

  beforeAll(async () => {
    clients = await Promise.all(Array.from({ length: CONNECTIONS }, () => database.connect("migrator")));
  });
  afterAll(() => Promise.all(clients.map((client) => client.end())));

  /** Holds the organization until every call waits for it, so that all of them go on in the same moment. */
  async function runTogether<T>(call: (client: pg.Client, index: number) => Promise<T>): Promise<T[]> {
    organization = await createOrganization(migrator);
    if (hasBillingRow) await migrator.query("select public.set_billing_account($1, null, null)", [organization.organizationId]);
    await grant(migrator, organization.organizationId, { key: "first", credits: 25 });
    await grant(migrator, organization.organizationId, { key: "second", credits: 25 });
    if (!hasBillingRow) await migrator.query("delete from public.billing_accounts where tenant_id = $1", [organization.organizationId]);
    await migrator.query("begin");
    await migrator.query("select 1 from public.tenants where id = $1 for update", [organization.organizationId]);
    const calls = Promise.all(clients.map(call));
    try {
      await waitForLockWaits(postgres, CONNECTIONS);
    } finally {
      await migrator.query("commit");
    }
    return calls;
  }

  it("the same key gives one row", async () => {
    const left = await runTogether((client, index) => record(client, organization, { key: "same", credits: 10 + index }));
    const rows = await readLedger(organization.organizationId);
    expect(rows).toHaveLength(1);
    // Every call answers after the one that wrote the row, so all see the same credits.
    expect(new Set(left)).toEqual(new Set([150 - Number(rows[0].credits)]));
  });

  it("different keys share the allowance and the prepaid credits without a gap", async () => {
    // 200 credits: 100 from the allowance, 50 prepaid, and 50 that nothing covers.
    const left = await runTogether((client, index) => record(client, organization, { key: `call-${index}`, credits: 10 }));
    expect(left.sort((a, b) => b - a)).toEqual(Array.from({ length: CONNECTIONS }, (_, index) => Math.max(0, 140 - index * 10)));
    expect(await balance(migrator, organization.organizationId)).toMatchObject({
      usedCredits: 200,
      usedPrepaidCredits: 50,
      prepaidCreditsLeft: 0,
      creditsLeft: 0,
    });
    const { rows } = await migrator.query("select credits_used from public.credit_grants where tenant_id = $1", [
      organization.organizationId,
    ]);
    expect(rows).toEqual([{ credits_used: "25" }, { credits_used: "25" }]);
  });
});
