import { createTestDatabase, createUser, installSql, readReleasedSql, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";

export interface Organization {
  organizationId: string;
  workspaceId: string;
  userId: string;
}

/** Who and what an operation is for. Without a workspace or a person, those of the organization count. */
export interface Operation {
  key: string;
  credits: number;
  feature?: string;
  workspaceId?: string | null;
  userId?: string | null;
}

export interface Result {
  key: string;
  credits: number;
  costMicros?: number | null;
  details?: Record<string, unknown> | null;
}

/** One row of `billing_balance`. */
export interface Balance {
  onLimit: string;
  monthlyCredits: number;
  usedCredits: number;
  usedPrepaidCredits: number;
  reservedCredits: number;
  prepaidCreditsLeft: number;
  creditsLeft: number;
}

/** The SQL files of the account tables, in their order. */
export async function installAccounts(migrator: pg.Client): Promise<void> {
  for (const sql of readReleasedSql("accounts")) await installSql(migrator, sql);
}

/** The SQL files of this package, in their order. */
export async function installBilling(migrator: pg.Client): Promise<void> {
  for (const sql of readReleasedSql("billing")) await installSql(migrator, sql);
}

export async function setDefaults(client: pg.Client, credits: number, onLimit: "stop" | "warn"): Promise<void> {
  await client.query("select public.set_billing_defaults($1, $2)", [credits, onLimit]);
}

/** A new database with the account tables and the billing tables. Without `defaults`, 100 credits a month and `stop`. */
export async function createBillingDatabase(
  options: { defaults?: [number, "stop" | "warn"] | null } = {},
): Promise<TestDatabase> {
  const { defaults = [100, "stop"] } = options;
  const database = await createTestDatabase();
  try {
    const migrator = await database.connect("migrator");
    await installAccounts(migrator);
    await installBilling(migrator);
    if (defaults !== null) await setDefaults(migrator, ...defaults);
    return database;
  } catch (error) {
    await database.drop();
    throw error;
  }
}

/** A new person with an organization and a workspace. */
export async function createOrganization(client: pg.Client): Promise<Organization> {
  const userId = await createUser(client);
  const { rows } = await client.query<{ workspace_id: string; tenant_id: string }>(
    "select * from public.ensure_personal_workspace($1)",
    [userId],
  );
  return { organizationId: rows[0].tenant_id, workspaceId: rows[0].workspace_id, userId };
}

function operationValues(organization: Organization, operation: Operation): unknown[] {
  const { key, credits, feature = "text", workspaceId = organization.workspaceId, userId = organization.userId } = operation;
  return [organization.organizationId, key, workspaceId, userId, feature, credits];
}

function resultValues({ costMicros = null, details = {} }: Pick<Result, "costMicros" | "details">): unknown[] {
  return [costMicros, details === null ? null : JSON.stringify(details)];
}

export async function reserve(
  client: pg.Client,
  organization: Organization,
  operation: Operation & { validSeconds?: number },
): Promise<{ isReserved: boolean; creditsLeft: number }> {
  const { rows } = await client.query<{ is_reserved: boolean; credits_left: string }>(
    "select * from public.reserve_usage($1, $2, $3, $4, $5, $6, $7)",
    [...operationValues(organization, operation), operation.validSeconds ?? 600],
  );
  return { isReserved: rows[0].is_reserved, creditsLeft: Number(rows[0].credits_left) };
}

/** Returns the credits left. */
export async function settle(client: pg.Client, organizationId: string, result: Result): Promise<number> {
  const { rows } = await client.query<{ credits_left: string }>(
    "select public.settle_usage($1, $2, $3, $4, $5) as credits_left",
    [organizationId, result.key, result.credits, ...resultValues(result)],
  );
  return Number(rows[0].credits_left);
}

export async function release(client: pg.Client, organizationId: string, key: string): Promise<void> {
  await client.query("select public.release_usage($1, $2)", [organizationId, key]);
}

/** Returns the credits left. */
export async function record(client: pg.Client, organization: Organization, operation: Operation & Result): Promise<number> {
  const { rows } = await client.query<{ credits_left: string }>(
    "select public.record_usage($1, $2, $3, $4, $5, $6, $7, $8) as credits_left",
    [...operationValues(organization, operation), ...resultValues(operation)],
  );
  return Number(rows[0].credits_left);
}

/** Returns whether the credits are new. */
export async function grant(
  client: pg.Client,
  organizationId: string,
  credits: { key: string; credits: number; expiresAt?: Date | null; reason?: string },
): Promise<boolean> {
  const { rows } = await client.query<{ is_new: boolean }>("select public.grant_credits($1, $2, $3, $4, $5) as is_new", [
    organizationId,
    credits.key,
    credits.credits,
    credits.expiresAt ?? null,
    credits.reason ?? "Test",
  ]);
  return rows[0].is_new;
}

export async function balance(client: pg.Client, organizationId: string): Promise<Balance> {
  const { rows } = await client.query<Record<string, string>>("select * from public.billing_balance($1)", [organizationId]);
  const row = rows[0];
  return {
    onLimit: row.on_limit,
    monthlyCredits: Number(row.monthly_credits),
    usedCredits: Number(row.used_credits),
    usedPrepaidCredits: Number(row.used_prepaid_credits),
    reservedCredits: Number(row.reserved_credits),
    prepaidCreditsLeft: Number(row.prepaid_credits_left),
    creditsLeft: Number(row.credits_left),
  };
}
