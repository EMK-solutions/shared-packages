import { randomUUID } from "node:crypto";
import { actingAs, createUser, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBillingDatabase, createOrganization, grant, record, reserve, type Organization } from "../testing/billing-database";
import { installTestClock, setClock } from "../testing/test-clock";

const DAY = 24 * 60 * 60 * 1000;

let database: TestDatabase;
let postgres: pg.Client;
let organization: Organization;
let organizationId: string;

beforeAll(async () => {
  database = await createBillingDatabase();
  postgres = await database.connect();
});
afterAll(() => database?.drop());
beforeEach(async () => {
  organization = await createOrganization(postgres);
  organizationId = organization.organizationId;
});

/** What the person sees. Without a person: a call that is signed in as nobody. */
const readSummary = (client: pg.Client, id: string, userId: string | null): Promise<Record<string, unknown>[]> =>
  actingAs(client, "authenticated", userId, async () => (await client.query("select * from public.usage_summary($1)", [id])).rows);

const inDays = (days: number): Date => new Date(Date.now() + days * DAY);

/** The first of the next month, 00:00 UTC. */
async function readNextMonth(): Promise<Date> {
  const { rows } = await postgres.query<{ now: Date }>("select now()");
  return new Date(Date.UTC(rows[0].now.getUTCFullYear(), rows[0].now.getUTCMonth() + 1, 1));
}

it("has nine columns, and none of them is the cost", async () => {
  const expiresAt = inDays(30);
  await postgres.query("select public.set_billing_account($1, 120, 'warn')", [organizationId]);
  await grant(postgres, organizationId, { key: "gift", credits: 50, expiresAt });
  await record(postgres, organization, { key: "a", credits: 130, costMicros: 9 });
  await reserve(postgres, organization, { key: "b", credits: 15 });
  expect(await readSummary(postgres, organizationId, organization.userId)).toEqual([
    {
      on_limit: "warn",
      monthly_credits: "120",
      used_credits: "130",
      used_prepaid_credits: "10",
      reserved_credits: "15",
      prepaid_credits_left: "40",
      credits_left: "25",
      resets_at: await readNextMonth(),
      prepaid_expires_at: expiresAt,
    },
  ]);
});

it("shows the defaults for an organization that used nothing", async () => {
  expect(await readSummary(postgres, organizationId, organization.userId)).toEqual([
    {
      on_limit: "stop",
      monthly_credits: "100",
      used_credits: "0",
      used_prepaid_credits: "0",
      reserved_credits: "0",
      prepaid_credits_left: "0",
      credits_left: "100",
      resets_at: await readNextMonth(),
      prepaid_expires_at: null,
    },
  ]);
});

it("has no row before the defaults are set", async () => {
  const withoutDefaults = await createBillingDatabase({ defaults: null });
  try {
    const client = await withoutDefaults.connect();
    const customer = await createOrganization(client);
    expect(await readSummary(client, customer.organizationId, customer.userId)).toEqual([]);
  } finally {
    await withoutDefaults.drop();
  }
});

describe("who sees it", () => {
  it.each(["owner", "admin", "member"])("the %s of the organization", async (role) => {
    const userId = await createUser(postgres);
    await postgres.query("insert into public.tenant_members (tenant_id, user_id, role) values ($1, $2, $3)", [organizationId, userId, role]);
    expect(await readSummary(postgres, organizationId, userId)).toHaveLength(1);
  });

  it("not the guest of a workspace", async () => {
    const userId = await createUser(postgres);
    await postgres.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'guest')", [
      organization.workspaceId,
      userId,
    ]);
    expect(await readSummary(postgres, organizationId, userId)).toEqual([]);
  });

  it("not the owner of another organization, and not a call without a person", async () => {
    const other = await createOrganization(postgres);
    expect(await readSummary(postgres, organizationId, other.userId)).toEqual([]);
    expect(await readSummary(postgres, organizationId, null)).toEqual([]);
  });

  it("nobody for an organization that does not exist", async () => {
    expect(await readSummary(postgres, randomUUID(), organization.userId)).toEqual([]);
  });
});

describe("prepaid_expires_at", () => {
  const read = async (): Promise<unknown> => (await readSummary(postgres, organizationId, organization.userId))[0].prepaid_expires_at;

  it("is the next end of credits that are left", async () => {
    const [next, later] = [inDays(20), inDays(30)];
    await grant(postgres, organizationId, { key: "used", credits: 5, expiresAt: inDays(10) });
    await record(postgres, organization, { key: "a", credits: 105 });
    await grant(postgres, organizationId, { key: "expired", credits: 5, expiresAt: inDays(-1) });
    await grant(postgres, organizationId, { key: "never", credits: 5 });
    expect(await read()).toBeNull();
    await grant(postgres, organizationId, { key: "later", credits: 5, expiresAt: later });
    await grant(postgres, organizationId, { key: "next", credits: 5, expiresAt: next });
    expect(await read()).toEqual(next);
    await record(postgres, organization, { key: "b", credits: 4 });
    expect(await read()).toEqual(next);
    await record(postgres, organization, { key: "c", credits: 1 });
    expect(await read()).toEqual(later);
  });
});

describe("resets_at", () => {
  let withClock: TestDatabase;
  let client: pg.Client;
  let customer: Organization;

  beforeAll(async () => {
    withClock = await createBillingDatabase();
    await installTestClock(await withClock.connect("migrator"));
    client = await withClock.connect();
    customer = await createOrganization(client);
  });
  afterAll(() => withClock?.drop());

  it.each([
    ["in the last second of December", "2026-12-31T23:59:59Z", "2027-01-01T00:00:00.000Z"],
    ["in the first second of January", "2027-01-01T00:00:00Z", "2027-02-01T00:00:00.000Z"],
    ["in February of a leap year", "2028-02-29T12:00:00Z", "2028-03-01T00:00:00.000Z"],
  ])("is the first of the next month in UTC, %s", async (_name, now, resetsAt) => {
    await setClock(client, now);
    for (const timeZone of ["UTC", "Pacific/Kiritimati", "America/Los_Angeles"]) {
      await client.query("select set_config('timezone', $1, false)", [timeZone]);
      const [summary] = await readSummary(client, customer.organizationId, customer.userId);
      expect((summary.resets_at as Date).toISOString(), timeZone).toBe(resetsAt);
    }
  });
});
