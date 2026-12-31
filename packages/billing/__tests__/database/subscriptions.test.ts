import { actingAs, createUser, errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { findCustomer, listCustomers, readSubscriptionSummary, replaceCustomer, saveCustomer } from "../../server/payment-calls";
import { syncCustomer } from "../../server/sync-customer";
import { FakeProvider, invoiceWith, PLANS, subscriptionWith } from "../../server/testing/fake-provider";
import { apiClient } from "../testing/api-client";
import { balance, createBillingDatabase, createOrganization, record, reserve, type Organization } from "../testing/billing-database";

const DAY = 86_400_000;
let database: TestDatabase;
let server: pg.Client;
let organization: Organization;
let customer: string;
let provider: FakeProvider;

const inDays = (days: number): string => new Date(Date.now() + days * DAY).toISOString();
const sync = (client: pg.Client = server): ReturnType<typeof syncCustomer> =>
  syncCustomer({ client: apiClient(client), provider, plans: PLANS }, customer, new Date());

beforeAll(async () => {
  // No free credits: everything that can be used is paid.
  database = await createBillingDatabase({ defaults: [0, "stop"] });
  server = await database.connect();
});
afterAll(() => database?.drop());
beforeEach(async () => {
  organization = await createOrganization(server);
  customer = `cus_${organization.organizationId}`;
  provider = new FakeProvider();
  await saveCustomer(apiClient(server), organization.organizationId, customer);
});

/** As a member reads it. */
async function summaryFor(userId: string): Promise<Awaited<ReturnType<typeof readSubscriptionSummary>>> {
  return actingAs(server, "authenticated", userId, () => readSubscriptionSummary(apiClient(server), organization.organizationId));
}

describe("a subscription", () => {
  it("lets the organization use credits only after a payment", async () => {
    const useOne = (key: string): Promise<boolean> => reserve(server, organization, { key, credits: 1 }).then(({ isReserved }) => isReserved);
    expect(await useOne("before")).toBe(false);

    provider.subscriptions.set(customer, [subscriptionWith({ periodEndsAt: inDays(30) })]);
    await sync();
    expect(await useOne("not paid yet")).toBe(false);

    provider.invoices.set(customer, [invoiceWith({ periodEndsAt: inDays(30) })]);
    await sync();
    expect((await balance(server, organization.organizationId)).creditsLeft).toBe(40_000);
    expect(await useOne("paid")).toBe(true);
  });

  it("gives the credits of an invoice once, also with ten runs at the same time", async () => {
    provider.subscriptions.set(customer, [subscriptionWith({ periodEndsAt: inDays(30) })]);
    provider.invoices.set(customer, [invoiceWith({ periodEndsAt: inDays(30) })]);
    const clients = await Promise.all(Array.from({ length: 10 }, () => database.connect()));
    const answers = await Promise.all(clients.map((client) => sync(client)));
    expect(answers).toEqual(answers.map(() => ({ kind: "synced", hasDuplicates: false })));
    expect((await balance(server, organization.organizationId)).creditsLeft).toBe(40_000);
  });

  it("keeps the paid credits after the cancellation, until the paid time ends", async () => {
    provider.invoices.set(customer, [invoiceWith({ periodEndsAt: inDays(30) })]);
    provider.subscriptions.set(customer, [subscriptionWith({ status: "canceled", periodEndsAt: inDays(30) })]);
    await sync();
    expect((await balance(server, organization.organizationId)).creditsLeft).toBe(40_000);
    expect(await summaryFor(organization.userId)).toMatchObject({ subscription: { status: "canceled", isActive: false } });
  });

  it("never lets a late run overwrite a later one", async () => {
    const start = (): Promise<string> =>
      server.query<{ sync: string }>("select sync from public.start_subscription_sync($1)", [customer]).then(({ rows }) => rows[0].sync);
    const apply = (run: string, status: string): Promise<string> =>
      server
        .query<{ answer: string }>("select public.apply_subscription($1, $2, 'sub', 'small', $3, false, null, null) as answer", [customer, run, status])
        .then(({ rows }) => rows[0].answer);
    const [first, second] = [await start(), await start()];
    expect(await apply(second, "canceled")).toBe("applied");
    expect(await apply(first, "active")).toBe("outdated");
    expect(await apply(second, "active")).toBe("outdated");
    expect(await summaryFor(organization.userId)).toMatchObject({ subscription: { status: "canceled" } });
    // A number that no run started.
    expect(await errorCode(apply("99", "active"))).toBe("23514");
  });

  it("is shown to members only", async () => {
    provider.subscriptions.set(customer, [subscriptionWith({ periodEndsAt: inDays(30), endsAt: inDays(30) })]);
    await sync();
    const summary = await summaryFor(organization.userId);
    expect(summary).toMatchObject({ kind: "ready", subscription: { planKey: "small", status: "active", isActive: true } });
    expect(await summaryFor(await createUser(server))).toEqual({ kind: "ready", subscription: null });
  });
});

describe("the customer", () => {
  it("stays the first one", async () => {
    const api = apiClient(server);
    expect(await saveCustomer(api, organization.organizationId, "cus_second")).toEqual({ kind: "saved", customerId: customer });
    expect(await findCustomer(api, organization.organizationId)).toEqual({ kind: "found", customerId: customer });
  });

  it("is one, also with ten first payments at the same time", async () => {
    const { organizationId } = await createOrganization(server);
    const clients = await Promise.all(Array.from({ length: 10 }, () => database.connect()));
    const answers = await Promise.all(clients.map((client, index) => saveCustomer(apiClient(client), organizationId, `cus_first_${organizationId}_${index}`)));
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1);
  });

  it("is replaced once when it is gone, without its state and with its credits", async () => {
    provider.subscriptions.set(customer, [subscriptionWith({ periodEndsAt: inDays(30) })]);
    provider.invoices.set(customer, [invoiceWith({ periodEndsAt: inDays(30) })]);
    await sync();
    const api = apiClient(server);
    const next = `${customer}_next`;
    expect(await replaceCustomer(api, organization.organizationId, customer, next)).toEqual({ kind: "saved", customerId: next });
    expect(await replaceCustomer(api, organization.organizationId, customer, "cus_late")).toEqual({ kind: "saved", customerId: next });
    expect(await summaryFor(organization.userId)).toEqual({ kind: "ready", subscription: null });
    expect((await balance(server, organization.organizationId)).creditsLeft).toBe(40_000);
    expect(await sync()).toEqual({ kind: "unknown_customer" });
  });

  it("belongs to one organization", async () => {
    const other = await createOrganization(server);
    expect(await saveCustomer(apiClient(server), other.organizationId, customer)).toEqual({ kind: "failed", code: "23505" });
  });

  it("goes with its organization", async () => {
    await server.query("delete from public.tenants where id = $1", [organization.organizationId]);
    expect(await sync()).toEqual({ kind: "unknown_customer" });
    expect(await saveCustomer(apiClient(server), organization.organizationId, "cus_new")).toEqual({ kind: "failed", code: "23503" });
  });

  it("comes in pages", async () => {
    const api = apiClient(server);
    const first = await listCustomers(api, null, 1);
    if (first.kind !== "listed") throw new Error("Not listed");
    const second = await listCustomers(api, first.customerIds[0], 1000);
    if (second.kind !== "listed") throw new Error("Not listed");
    const { rows } = await server.query<{ count: number }>("select count(*)::int as count from public.billing_customers");
    expect(first.customerIds.length + second.customerIds.length).toBe(rows[0].count);
    expect(second.customerIds).not.toContain(first.customerIds[0]);
  });
});

describe("withdraw_credits", () => {
  const withdraw = (key: string): Promise<boolean> =>
    server
      .query<{ done: boolean }>("select public.withdraw_credits($1, $2) as done", [organization.organizationId, key])
      .then(({ rows }) => rows[0].done);

  it("ends the unused credits of a refund, and the next run does not bring them back", async () => {
    provider.invoices.set(customer, [invoiceWith({ periodEndsAt: inDays(30) })]);
    await sync();
    await record(server, organization, { key: "used", credits: 100 });
    expect(await withdraw("invoice:in_1")).toBe(true);
    expect(await withdraw("invoice:in_1")).toBe(false);
    await sync();
    expect(await balance(server, organization.organizationId)).toMatchObject({ creditsLeft: 0, usedPrepaidCredits: 100 });
  });

  it("follows a refund by itself", async () => {
    provider.invoices.set(customer, [invoiceWith({ periodEndsAt: inDays(30) })]);
    await sync();
    provider.invoices.set(customer, [invoiceWith({ periodEndsAt: inDays(30), isRefunded: true })]);
    await sync();
    expect((await balance(server, organization.organizationId)).creditsLeft).toBe(0);
  });

  it("changes nothing for an unknown key", async () => expect(await withdraw("other")).toBe(false));
});
