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

## Life cycle of an operation

An operation is one paid request, such as a model call. The server chooses its key, for example a UUID. The key is unique in the organization.

| Call | When | What it does |
|---|---|---|
| `reserve_usage` | Before the request | Holds the most credits that it can cost. With `stop` and too few credits left, `is_reserved` is false and nothing is written: do not start the request |
| `settle_usage` | After the request | Replaces the reservation by a row in the ledger, with the real credits and cost |
| `release_usage` | After a request that cost nothing | Gives the reserved credits back |
| `record_usage` | After a request without a reservation | Adds the row in the ledger. For an app that only warns. A reservation with the same key ends |

With the client of `service_role`:

```ts
const operation = { p_tenant_id: organizationId, p_operation_key: crypto.randomUUID() };

const { data, error } = await supabase
  .rpc("reserve_usage", {
    ...operation,
    p_workspace_id: workspaceId, // or null
    p_user_id: userId, // or null
    p_feature: "summary",
    p_credits: 40, // the most that it can cost
    p_valid_seconds: 600, // longer than the request can take, at most one day
  })
  .single();
if (error) throw error;
if (!data.is_reserved) return limitReached(data.credits_left);

// The paid request. When it fails and cost nothing: supabase.rpc("release_usage", operation)

const { data: creditsLeft, error: settleError } = await supabase.rpc("settle_usage", {
  ...operation,
  p_credits: 13,
  p_cost_micros: 12_300, // or null when it is not known
  p_details: { model: "small" },
});
```

- **More than was reserved** is booked in full, also above the limit. Only the next reservation is refused.
- **After the time of a reservation** its credits are free again. A late `settle_usage` still books, because the money was spent.
- **`release_usage` at the same time as `reserve_usage`** for the same key waits for it, and then releases the reservation.
- **With `warn`** `reserve_usage` never refuses. The credits left are never below 0.
- **Calls at the same time** for one organization run one after the other, so they never reserve more than there is. Organizations do not wait for each other. A call holds its lock until the end of its transaction, so never keep one open during the request.

### Errors

A call that fails changes nothing.

| Code | Meaning |
|---|---|
| `22023` | An amount is too large, a reservation is not for 1 second to 1 day, or the end of prepaid credits is infinity. In `settle_usage` and `record_usage` also negative or missing credits |
| `23502` | A key, a feature or a reason is missing. In `reserve_usage` and `grant_credits` also the credits |
| `23503` | The organization or the person does not exist, or the workspace is not in the organization |
| `23505` | `reserve_usage`: the key was used already |
| `23514` | `reserve_usage` and `grant_credits`: the credits are 0 or less. `record_usage` and `settle_usage`: the cost is negative |
| `25001` | The transaction has another isolation level than `read committed` |
| `55000` | `set_billing_defaults` was never called |
| `P0002` | `settle_usage`: there is no reservation, for example because it was released |

## Allowance, prepaid credits and months

- **The month** is the calendar month in UTC, for every organization. An operation belongs to the month in which it was reserved, also when it ends after midnight.
- **The allowance** starts anew each month. What is left does not carry over, and what was used above it is no debt.
- **Prepaid credits** stay until they are used or expire. An operation uses the allowance of its month first, then the prepaid credits that expire first, and those without an end last. With the same end, the older ones go first.
- **Prepaid credits that expire during an operation** can still pay for it, when they were valid at its reservation.
- **A change of the allowance** works at once, and what was used this month still counts. With 2,000 used, a change from 3,000 to 5,000 leaves 3,000, and a change to 1,000 leaves 0.

`set_billing_defaults` changes every organization without a value of its own. `set_billing_account` gives one organization its own values, and null means the default:

```sql
select public.set_billing_account('<organization>', 5000, null);
```

`grant_credits` adds prepaid credits, also by hand in the SQL editor. The values are the organization, a key, the credits, the end or null, and the reason:

```sql
select public.grant_credits('<organization>', 'support-2027-01-a', 1000, null, 'Lost work');
```

A key works once in an organization. A repeated call returns false and changes nothing, also with other values.

A member reads the usage with `usage_summary`. It has one row: `on_limit`, `monthly_credits`, `used_credits`, `used_prepaid_credits`, `reserved_credits`, `prepaid_credits_left`, `credits_left`, `resets_at` and `prepaid_expires_at`, the next end of prepaid credits that are left. The guest of a workspace gets no row.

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

It compares the tables with their columns, constraints, indexes, triggers, rules, policies, row security and rights, and the functions with their parameters, defaults, settings, text and rights. It also reports foreign keys that are turned off, an unlogged table, a table that inherits from one of these, a second function with the name of one of these, and a table or function that belongs to another role than the others.

An app may add only indexes that are not unique.
