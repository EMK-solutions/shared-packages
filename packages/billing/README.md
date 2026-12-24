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

## Rules for a server

- **Isolation level.** `reserve_usage`, `settle_usage`, `record_usage`, `grant_credits` and `set_billing_account` need `read committed`, the default. With another level they fail with `25001`, because two operations at the same time could use the same credits.
- **Largest amounts.** The credits of one operation, one grant and one allowance are at most 1,000,000,000,000. The cost of one operation is at most as many micros, a million US dollars. A larger amount fails with `22023` and changes nothing.
- **A key is used once.** `reserve_usage` with a key that is reserved or in the ledger always fails with `23505`, also when too few credits are left. Repeated calls of `settle_usage`, `release_usage` and `record_usage` change nothing.
- **Try `settle_usage` once more after `23503`.** It can fail with this code when the workspace is deleted at the same moment. The reservation stays, and the second call books it without the workspace. When the second call fails with `23503` too, the organization is gone.
- **`record_usage` for a workspace or a person that is gone** fails with `23503` and books nothing. The caller decides: it can call again with the same key and null for both, and the operation then counts for the organization alone.
- **A new month and open reservations.** An operation counts for the month in which it was reserved. While it is open, its reservation also holds credits of the new month.
- **An expired reservation** holds no credits any more, but its row stays, as a trace of a process that died. It can still be settled or released. Nothing deletes such rows.

## Find differences

Call this in the database tests of the app, as `service_role`. No row means that the tables and functions are as released:

```sql
select * from public.billing_schema_differences();
```

It compares the tables with their columns, constraints, indexes, triggers, policies and rights, and the functions with their parameters, defaults, settings, text and rights. It also reports a second function with the name of one of these, and a table or function that belongs to another role than the others.

An app may add only indexes that are not unique.
