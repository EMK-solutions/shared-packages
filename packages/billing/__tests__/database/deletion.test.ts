import { errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBillingDatabase, createOrganization, grant, record, release, reserve, settle, type Organization } from "../testing/billing-database";
import { waitForLockWaits } from "../testing/lock-waits";

const FOREIGN_KEY_VIOLATION = "23503";
const TABLES = ["billing_accounts", "credit_grants", "usage_reservations", "usage_ledger"];

let database: TestDatabase;
let postgres: pg.Client;
/** The deletion of the account and the booking, each on a connection of its own. */
let deleting: pg.Client;
let booking: pg.Client;
let organization: Organization;

beforeAll(async () => {
  database = await createBillingDatabase();
  postgres = await database.connect();
  deleting = await database.connect("migrator");
  booking = await database.connect("migrator");
});
afterAll(() => database?.drop());

/** A row in every table, and one open reservation. */
beforeEach(async () => {
  organization = await createOrganization(postgres);
  await grant(postgres, organization.organizationId, { key: "gift", credits: 5 });
  await record(postgres, organization, { key: "done", credits: 5 });
  await reserve(postgres, organization, { key: "open", credits: 5 });
});

async function countRows(table: string): Promise<number> {
  const { rows } = await postgres.query<{ count: number }>(
    `select count(*)::int as count from public.${table} where tenant_id = $1`,
    [organization.organizationId],
  );
  return rows[0].count;
}

async function expectNothingLeft(): Promise<void> {
  for (const table of TABLES) expect(`${table}: ${await countRows(table)}`).toBe(`${table}: 0`);
}

const deleteOrganization = (client: pg.Client): Promise<unknown> =>
  client.query("delete from public.tenants where id = $1", [organization.organizationId]);
const deletePerson = (client: pg.Client): Promise<unknown> =>
  client.query("delete from auth.users where id = $1", [organization.userId]);

async function readOwners(table: string): Promise<unknown[]> {
  const { rows } = await postgres.query(
    `select operation_key, workspace_id, user_id, credits from public.${table} where tenant_id = $1 order by operation_key`,
    [organization.organizationId],
  );
  return rows;
}

describe("a deletion", () => {
  it("of the organization takes its rows along, and no others", async () => {
    const other = organization;
    organization = await createOrganization(postgres);
    await record(postgres, organization, { key: "done", credits: 5 });
    await deleteOrganization(postgres);
    await expectNothingLeft();
    organization = other;
    for (const table of TABLES) expect(await countRows(table)).toBe(1);
  });

  it("of the person keeps the usage without the person", async () => {
    await deletePerson(postgres);
    const { workspaceId } = organization;
    expect(await readOwners("usage_ledger")).toEqual([
      { operation_key: "done", workspace_id: workspaceId, user_id: null, credits: "5" },
    ]);
    expect(await readOwners("usage_reservations")).toEqual([
      { operation_key: "open", workspace_id: workspaceId, user_id: null, credits: "5" },
    ]);
    await settle(postgres, organization.organizationId, { key: "open", credits: 4 });
    expect(await readOwners("usage_ledger")).toMatchObject([{ operation_key: "done" }, { operation_key: "open", user_id: null }]);
  });

  it("of the workspace keeps the usage without the workspace", async () => {
    await postgres.query("delete from public.workspaces where id = $1", [organization.workspaceId]);
    const { userId } = organization;
    expect(await readOwners("usage_ledger")).toEqual([{ operation_key: "done", workspace_id: null, user_id: userId, credits: "5" }]);
    await settle(postgres, organization.organizationId, { key: "open", credits: 4 });
    expect(await readOwners("usage_ledger")).toMatchObject([
      { operation_key: "done" },
      { operation_key: "open", workspace_id: null, user_id: userId },
    ]);
  });
});

/** Each books for the person of the organization. */
const BOOKINGS: { name: string; book: (client: pg.Client) => Promise<unknown> }[] = [
  { name: "record_usage", book: (client) => record(client, organization, { key: "new", credits: 5 }) },
  { name: "reserve_usage", book: (client) => reserve(client, organization, { key: "new", credits: 5 }) },
  { name: "settle_usage", book: (client) => settle(client, organization.organizationId, { key: "open", credits: 4 }) },
];

describe.each(BOOKINGS)("$name and the deletion of the account at the same time", ({ book }) => {
  /** The locks of an app that deletes an account: first the person, then the organization. */
  async function lockAccount(): Promise<void> {
    await deleting.query("select 1 from auth.users where id = $1 for update", [organization.userId]);
    await deleting.query("select 1 from public.tenants where id = $1 for update", [organization.organizationId]);
  }

  async function deleteAccount(): Promise<void> {
    await deleteOrganization(deleting);
    await deletePerson(deleting);
    await deleting.query("commit");
  }

  it("waits for a deletion that came first, and then finds no organization", async () => {
    await deleting.query("begin");
    // Only the first lock: with the locks in the other order, the booking would hold the organization now.
    await deleting.query("select 1 from auth.users where id = $1 for update", [organization.userId]);
    const result = errorCode(book(booking));
    await waitForLockWaits(postgres, 1);
    await lockAccount();
    await deleteAccount();
    expect(await result).toBe(FOREIGN_KEY_VIOLATION);
    await expectNothingLeft();
  });

  it("makes a deletion wait that came later, and leaves nothing behind", async () => {
    await booking.query("begin");
    await book(booking);
    await deleting.query("begin");
    const deletion = lockAccount().then(deleteAccount);
    await waitForLockWaits(postgres, 1);
    await booking.query("commit");
    await deletion;
    await expectNothingLeft();
    expect(await errorCode(book(booking))).toBe(FOREIGN_KEY_VIOLATION);
  });
});

/** Without a person, the lock of the organization is the only one that comes in the right order. */
const CALLS_WITHOUT_PERSON: [string, (client: pg.Client) => Promise<unknown>, string | null][] = [
  ["record_usage", (client) => record(client, organization, { key: "new", credits: 5, userId: null }), FOREIGN_KEY_VIOLATION],
  ["reserve_usage", (client) => reserve(client, organization, { key: "new", credits: 5, userId: null }), FOREIGN_KEY_VIOLATION],
  ["settle_usage", (client) => settle(client, organization.organizationId, { key: "open", credits: 4 }), FOREIGN_KEY_VIOLATION],
  ["grant_credits", (client) => grant(client, organization.organizationId, { key: "new", credits: 5 }), FOREIGN_KEY_VIOLATION],
  ["release_usage", (client) => release(client, organization.organizationId, "open"), null],
  ["save_billing_customer", (client) => client.query("select public.save_billing_customer($1, 'cus')", [organization.organizationId]), FOREIGN_KEY_VIOLATION],
  ["replace_billing_customer", (client) => client.query("select public.replace_billing_customer($1, 'cus', 'new')", [organization.organizationId]), FOREIGN_KEY_VIOLATION],
  ["withdraw_credits", (client) => client.query("select public.withdraw_credits($1, 'gift')", [organization.organizationId]), FOREIGN_KEY_VIOLATION],
];

it.each(CALLS_WITHOUT_PERSON)("%s without a person waits for a deletion of the organization, without a deadlock", async (_name, call, code) => {
  await postgres.query("update public.usage_reservations set user_id = null where tenant_id = $1", [organization.organizationId]);
  await deleting.query("begin");
  await deleting.query("select 1 from public.tenants where id = $1 for update", [organization.organizationId]);
  const result = errorCode(call(booking));
  await waitForLockWaits(postgres, 1);
  const deletion = await errorCode(deleteOrganization(deleting));
  await deleting.query("commit");
  expect({ deletion, call: await result }).toEqual({ deletion: null, call: code });
  await expectNothingLeft();
});

it("settles without the person when the person is deleted at the same time and the organization stays", async () => {
  await deleting.query("begin");
  await deletePerson(deleting);
  const result = settle(booking, organization.organizationId, { key: "open", credits: 4 });
  await waitForLockWaits(postgres, 1);
  await deleting.query("commit");
  expect(await result).toBe(96);
  expect(await readOwners("usage_ledger")).toMatchObject([{ operation_key: "done" }, { operation_key: "open", user_id: null, credits: "4" }]);
});

it("can settle again when the workspace is deleted at the same time", async () => {
  await deleting.query("begin");
  await deleting.query("delete from public.workspaces where id = $1", [organization.workspaceId]);
  const settleOpen = (): Promise<number> => settle(booking, organization.organizationId, { key: "open", credits: 4 });
  const first = errorCode(settleOpen());
  await waitForLockWaits(postgres, 1);
  await deleting.query("commit");
  expect(await first).toBe(FOREIGN_KEY_VIOLATION);
  // The failed call changed nothing, so the reservation is still there, now without the workspace.
  expect(await settleOpen()).toBe(96);
  expect(await readOwners("usage_ledger")).toMatchObject([{ operation_key: "done" }, { operation_key: "open", workspace_id: null }]);
});
