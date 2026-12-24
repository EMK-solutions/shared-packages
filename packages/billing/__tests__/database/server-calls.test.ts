import { randomUUID } from "node:crypto";
import { actingAs, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BillingClient } from "../../server/billing-client";
import { releaseUsage, reserveUsage, settleUsage, type UsageRequest } from "../../server/operations";
import { readUsageSummary } from "../../server/read-summary";
import { apiClient } from "../testing/api-client";
import { balance, createBillingDatabase, createOrganization, grant, type Organization } from "../testing/billing-database";
import { waitForLockWaits } from "../testing/lock-waits";

let database: TestDatabase;
let postgres: pg.Client;
let organization: Organization;
let organizationId: string;
/** As the server calls the functions, with the service role. */
let server: BillingClient;

beforeAll(async () => {
  database = await createBillingDatabase();
  postgres = await database.connect();
  const connection = await database.connect();
  await connection.query("set role service_role");
  server = apiClient(connection);
});
afterAll(() => database?.drop());
beforeEach(async () => {
  organization = await createOrganization(postgres);
  organizationId = organization.organizationId;
});

function request(values: Partial<UsageRequest> = {}): UsageRequest {
  const { workspaceId, userId } = organization;
  return { organizationId, operationKey: "a", workspaceId, userId, feature: "summary", credits: 40, validSeconds: 600, ...values };
}

async function readLedger(): Promise<unknown[]> {
  const { rows } = await postgres.query(
    `select operation_key, workspace_id, user_id, feature, credits::int, cost_micros::int, details
     from public.usage_ledger where tenant_id = $1`,
    [organizationId],
  );
  return rows;
}

const readSummary = (userId: string | null): ReturnType<typeof readUsageSummary> =>
  actingAs(postgres, "authenticated", userId, () => readUsageSummary(apiClient(postgres), organizationId));

describe("reserveUsage", () => {
  it("reserves, and refuses what does not fit", async () => {
    expect(await reserveUsage(server, request())).toEqual({ kind: "reserved", creditsLeft: 60 });
    expect(await reserveUsage(server, request({ operationKey: "b", credits: 61 }))).toEqual({ kind: "refused", creditsLeft: 60 });
    const { rows } = await postgres.query(
      `select operation_key, workspace_id, user_id, feature, credits::int, expires_at - created_at = interval '10 minutes' as is_valid_for_10_minutes
       from public.usage_reservations where tenant_id = $1`,
      [organizationId],
    );
    expect(rows).toEqual([
      {
        operation_key: "a",
        workspace_id: organization.workspaceId,
        user_id: organization.userId,
        feature: "summary",
        credits: 40,
        is_valid_for_10_minutes: true,
      },
    ]);
  });

  it("reserves without a workspace and a person", async () => {
    expect(await reserveUsage(server, request({ workspaceId: null, userId: null }))).toMatchObject({ kind: "reserved" });
  });

  it("gives the code of an error", async () => {
    await reserveUsage(server, request());
    expect(await reserveUsage(server, request())).toEqual({ kind: "failed", code: "23505" });
    expect(await reserveUsage(server, request({ operationKey: "b", credits: 2e12 }))).toEqual({ kind: "failed", code: "22023" });
    expect(await reserveUsage(server, request({ operationKey: "b", workspaceId: randomUUID() }))).toEqual({ kind: "failed", code: "23503" });
  });
});

describe("settleUsage", () => {
  it("books the operation once", async () => {
    await reserveUsage(server, request());
    const result = { organizationId, operationKey: "a", credits: 13, costMicros: 12_300, details: { model: "small", tokens: 5 } };
    expect(await settleUsage(server, result)).toEqual({ kind: "settled", creditsLeft: 87 });
    expect(await settleUsage(server, result)).toEqual({ kind: "settled", creditsLeft: 87 });
    expect(await readLedger()).toEqual([
      {
        operation_key: "a",
        workspace_id: organization.workspaceId,
        user_id: organization.userId,
        feature: "summary",
        credits: 13,
        cost_micros: 12_300,
        details: { model: "small", tokens: 5 },
      },
    ]);
  });

  it("books without a cost and details", async () => {
    await reserveUsage(server, request());
    await settleUsage(server, { organizationId, operationKey: "a", credits: 13, costMicros: null });
    expect(await readLedger()).toMatchObject([{ cost_micros: null, details: {} }]);
  });

  it("fails without a reservation", async () => {
    const answer = await settleUsage(server, { organizationId, operationKey: "a", credits: 13, costMicros: null });
    expect(answer).toEqual({ kind: "failed", code: "P0002" });
  });

  it.each<[string, { organizationId?: string; credits?: number; costMicros?: number }, string]>([
    ["an organization that does not exist", { organizationId: randomUUID() }, "23503"],
    ["too many credits", { credits: 2e12 }, "22023"],
    ["negative credits", { credits: -1 }, "22023"],
    ["a negative cost", { costMicros: -1 }, "23514"],
    ["an id that is not a UUID", { organizationId: "organization" }, "22P02"],
    ["half a credit", { credits: 0.5 }, "22P02"],
    ["credits above a bigint", { credits: 1e20 }, "22003"],
  ])("fails for %s, and changes nothing", async (_name, values, code) => {
    await reserveUsage(server, request());
    const answer = await settleUsage(server, { organizationId, operationKey: "a", credits: 13, costMicros: 5, ...values });
    expect(answer).toEqual({ kind: "failed", code });
    expect(await settleUsage(server, { organizationId, operationKey: "a", credits: 13, costMicros: 5 })).toMatchObject({ kind: "settled" });
  });

  it("can be repeated after a call that waited too long", async () => {
    await reserveUsage(server, request());
    const [holder, impatient] = [await database.connect(), await database.connect()];
    await impatient.query("set statement_timeout = '200ms'");
    await impatient.query("set role service_role");
    const result = { organizationId, operationKey: "a", credits: 13, costMicros: 5 };
    await holder.query("begin");
    await holder.query("select 1 from public.billing_accounts where tenant_id = $1 for update", [organizationId]);
    expect(await settleUsage(apiClient(impatient), result)).toEqual({ kind: "failed", code: "57014" });
    await holder.query("rollback");
    expect(await readLedger()).toEqual([]);
    expect(await settleUsage(apiClient(impatient), result)).toEqual({ kind: "settled", creditsLeft: 87 });
  });

  it("books on the organization when the workspace is deleted at the same moment", async () => {
    await reserveUsage(server, request());
    const deleting = await database.connect();
    await deleting.query("begin");
    await deleting.query("delete from public.workspaces where id = $1", [organization.workspaceId]);
    const answer = settleUsage(server, { organizationId, operationKey: "a", credits: 13, costMicros: 5 });
    await waitForLockWaits(postgres, 1);
    await deleting.query("commit");
    expect(await answer).toEqual({ kind: "settled", creditsLeft: 87 });
    expect(await readLedger()).toMatchObject([{ operation_key: "a", workspace_id: null, user_id: organization.userId, credits: 13 }]);
  });

  it("fails when the organization is gone", async () => {
    await reserveUsage(server, request());
    await postgres.query("delete from public.tenants where id = $1", [organizationId]);
    const answer = await settleUsage(server, { organizationId, operationKey: "a", credits: 13, costMicros: 5 });
    expect(answer).toEqual({ kind: "failed", code: "23503" });
  });
});

it("releaseUsage gives the credits back, also when there is nothing to release", async () => {
  await reserveUsage(server, request());
  expect(await releaseUsage(server, { organizationId, operationKey: "a" })).toEqual({ kind: "released" });
  expect(await balance(postgres, organizationId)).toMatchObject({ reservedCredits: 0, creditsLeft: 100 });
  expect(await releaseUsage(server, { organizationId, operationKey: "a" })).toEqual({ kind: "released" });
});

describe("readUsageSummary", () => {
  it("gives a member the usage", async () => {
    const expiresAt = new Date(Date.now() + 86_400_000);
    await grant(postgres, organizationId, { key: "gift", credits: 50, expiresAt });
    await reserveUsage(server, request({ credits: 130 }));
    await settleUsage(server, { organizationId, operationKey: "a", credits: 130, costMicros: 5 });
    await reserveUsage(server, request({ operationKey: "b", credits: 15 }));
    const answer = await readSummary(organization.userId);
    expect(answer).toEqual({
      kind: "ready",
      summary: {
        onLimit: "stop",
        monthlyCredits: 100,
        usedCredits: 130,
        usedPrepaidCredits: 30,
        reservedCredits: 15,
        prepaidCreditsLeft: 20,
        creditsLeft: 5,
        resetsAt: expect.stringMatching(/^\d{4}-\d{2}-01T00:00:00\+00:00$/),
        prepaidExpiresAt: expect.any(String),
      },
    });
    const { summary } = answer as { summary: { prepaidExpiresAt: string } };
    expect(new Date(summary.prepaidExpiresAt)).toEqual(expiresAt);
  });

  it("gives nothing to a person of another organization", async () => {
    const other = await createOrganization(postgres);
    expect(await readSummary(other.userId)).toEqual({ kind: "ready", summary: null });
  });

  it("fails without a signed-in person", async () => {
    const answer = await actingAs(postgres, "anon", null, () => readUsageSummary(apiClient(postgres), organizationId));
    expect(answer).toEqual({ kind: "failed", code: "42501" });
  });

  it("fails with the service role, which may not call it", async () => {
    expect(await readUsageSummary(server, organizationId)).toEqual({ kind: "failed", code: "42501" });
  });
});
