# @emk/billing

Usage and limits for apps with [Supabase](https://supabase.com/docs) and [`@emk/accounts`](../accounts/README.md). An organization has a monthly allowance of credits and can have prepaid credits. Every paid operation is one row in a ledger. An app can stop at the limit or only warn.

The package knows no price, no plan and no payment.

| Import | Holds |
|---|---|
| `@emk/billing/core/credits` | `microsFromUsd` and `creditsForCost` |

## Credits

A credit is a whole number, and so is a cost in micros, the millionths of a US dollar. Each app has its own rate and converts once for each operation. Both functions round up:

```ts
import { creditsForCost, microsFromUsd } from "@emk/billing/core/credits";

const costMicros = microsFromUsd(0.0123); // 12300
creditsForCost(costMicros, 1000); // 13, with a credit worth 0.001 US dollars
```

## Copy the SQL

The SQL needs the tables of `@emk/accounts`, so copy those first. Run both in the folder that holds `supabase/`:

```bash
pnpm exec emk-accounts copy
pnpm exec emk-billing copy
```

`emk-billing check` finds a copy that is missing or changed. Both commands work as [described for `@emk/accounts`](../accounts/README.md#copy-the-sql).

Then set the allowance for every organization in a migration of your own. Without it, no operation can be reserved or booked:

```sql
select public.set_billing_defaults(1000, 'stop'); -- or 'warn'
```

## Who may do what

| Role | The five tables | Functions |
|---|---|---|
| `anon` | nothing | none |
| `authenticated` | nothing | `usage_summary`, with a row only for a member of the organization |
| `service_role` | read | `set_billing_defaults`, `set_billing_account`, `grant_credits`, `reserve_usage`, `settle_usage`, `release_usage`, `record_usage`, `billing_schema_differences` |

The ledger also holds the real cost of an operation. It is internal, and `usage_summary` does not give it.

Call the functions with the default isolation level, `read committed`. With `repeatable read`, two operations at the same time could use the same credits.

## Find differences

Call this in the database tests of the app, as `service_role`. No row means that the tables and functions are as released:

```sql
select * from public.billing_schema_differences();
```

An app may add only indexes that are not unique.
