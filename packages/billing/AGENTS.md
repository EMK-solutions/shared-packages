# AGENTS.md — @emk/billing

## Overview

Usage, limits and the plan of an organization: a monthly allowance of credits, prepaid credits, reservations, a ledger, and a subscription.

```
core/       # Credits and cost (credits.ts), the usage of an organization and its level (usage-summary.ts),
            # plans (plans.ts), the state of a subscription, the credits of a paid invoice (paid-credits.ts)
server/     # The calls of the functions (operations.ts, read-summary.ts) and the client that they need (billing-client.ts),
            # the use cases of payments, and PaymentProvider, what they need from a payment service
stripe/     # The only code that knows Stripe: the provider, the webhook, the setup of the plans
messages/   # en.json, fr.json, index.ts: the texts under the name `usage`. payments*: those under `payments`
ui/         # UsagePanel, UsageNotice, PlanCards, SubscriptionPanel, "use client"
styles.css  # The @source line: where Tailwind finds the classes of ui/
cli/        # The command emk-billing. It passes the name and the SQL folder to the shared command
sql/        # The released SQL. The build copies it to dist/sql/
__tests__/  # The database tests (database/) and their helpers (testing/)
```

The code of the command and the helpers for a test database are in [`packages/sql-tools`](../sql-tools/AGENTS.md).

## Key Rules

The package ESLint config enforces rules 1 to 4.

1. No framework, Supabase client, or file outside the package. No other workspace package except `@emk/sql-tools`, and only in `cli/` and `__tests__/`.
2. `core/`, `server/` and `messages/` import no package. `server/` may import `core/`.
3. `ui/` imports only `react`, `use-intl`, `core/` and its own files. It uses the color names of the theme of `@emk/ui-kit`, and no control of it. `react` and `use-intl` are optional peers, because a server needs neither. Both are also `devDependencies` here.
4. `cli/` and `__tests__/` follow the rules of [`accounts`](../accounts/AGENTS.md#key-rules).
5. The package holds no price, no plan, no rate and no name of an app. The app passes its plans.
6. The cost of an operation is internal. No function for `authenticated` returns it.
7. No function in `server/` throws. It checks the shape of each answer by hand. Each call has the parameter names of the SQL and names all of them, also when the value is null.
8. Only `settleUsage` repeats a call, once and only after `23503`. That is safe because `settle_usage` books a key once. Do not repeat `reserve_usage`: a known key is an error.
9. `ui/` never shows what an operation cost. Only the plan cards show a price. A color never says something that no text says. Each day is written with `useUsageDate`, in UTC. The components never read the clock: the app passes `now`.
10. Only `stripe/` imports `stripe`. The use cases in `server/` know `PaymentProvider`, so a test needs no account.
11. **Credits exist only for money that came in.** Neither the status of a subscription nor that of an invoice gives credits: Stripe also calls an invoice paid that a balance covered. The key of a grant holds the id of the invoice.
12. **An event of the payment service is only a hint.** `syncCustomer` reads the state from the payment service. Never store what an event says.
13. Never log an error of the payment service: it can hold an address. `providerErrorCode` gives a code.
14. Imports inside the package are relative. Outside code imports `@emk/billing/<path>`. Run `pnpm sync:exports` after you add, move or delete a file.

## SQL rules

1. **A released file never changes**, also not a comment. A change is a new file with the next number.
2. The functions that change credits first call `lock_billing_account`, then read. It locks the person, the organization and its billing row, in this order. Another order can end in a deadlock with the deletion of an account. It refuses every isolation level except `read committed`. `release_usage` takes the locks of the organization and its billing row in the same order, but without these errors, because there may be nothing to release.
   An operation in the ledger never has a reservation: a function that books deletes it.
3. The ledger is only added to. Nobody but the functions writes the tables.
4. `billing_schema_differences()` holds the parameters and a checksum of the body of every other function. It must run on Postgres 15 and later, so a right or a column of a newer version needs a check of the version. When you change a body, run `pnpm test:db`: the error shows the new value.
5. No amount is above 1,000,000,000,000. The tables check it, and `require_billing_amounts` gives the clear error. A new amount gets both.
6. The file needs the tables of `@emk/accounts`. No code here imports that package. The tests read its SQL with `readReleasedSql("accounts")`.

## Commands

```bash
pnpm --filter @emk/billing test
pnpm --filter @emk/billing typecheck
pnpm test:db         # In the root folder. The database tests, see "Database tests" there
```
