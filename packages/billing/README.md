# @emk/billing

Usage and limits for apps with [Supabase](https://supabase.com/docs) and [`@emk/accounts`](../accounts/README.md). An organization has a monthly allowance of credits and can have prepaid credits. Every paid operation is one row in a ledger. An app can stop at the limit or only warn.

It can also sell monthly plans with Stripe: see [Subscriptions](#subscriptions). The app holds the plans and prices.

## Install

```bash
pnpm add \
  https://github.com/EMK-solutions/shared-packages/releases/download/accounts-v0.1.0/emk-accounts-0.1.0.tgz \
  https://github.com/EMK-solutions/shared-packages/releases/download/billing-v0.2.0/emk-billing-0.2.0.tgz
```

`@emk/accounts` brings the tables of the organizations, which the SQL needs. The code of the two packages does not depend on each other. An app that shows the panel also installs `react` 19 and `use-intl` 4. They are optional peers, so a server needs neither.

The panel also needs Tailwind CSS 4 and a theme. That is either the one of [`@emk/ui-kit`](../ui-kit/README.md), or [an own theme with the same color names](#show-the-usage):

```bash
pnpm add https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.1/emk-ui-kit-0.1.1.tgz react-dom
```

Then:

1. [Copy the SQL](#copy-the-sql) of both packages, `accounts` first.
2. Set the allowance in a migration of your own, after both copies.
3. Call the [server functions](#life-cycle-of-an-operation) around each paid request.
4. [Show the usage](#show-the-usage).

| Import | Holds |
|---|---|
| `@emk/billing/core/credits` | `microsFromUsd` and `creditsForCost` |
| `@emk/billing/core/usage-summary` | `UsageSummary`, `allowanceUsed` and `usageLevel`: `normal`, `near` with at most 20% left, or `reached`. Never `near` with only prepaid credits |
| `@emk/billing/server/operations` | `reserveUsage`, `settleUsage` and `releaseUsage`, for a server with the service role |
| `@emk/billing/server/read-summary` | `readUsageSummary`, with the client of the signed-in person |
| `@emk/billing/server/billing-client` | The types `BillingClient` and `BillingFailure` |
| `@emk/billing/ui/usage-panel` | `UsagePanel`: the credits of an organization this month |
| `@emk/billing/ui/usage-notice` | `UsageNotice`: one line when few credits or none are left |
| `@emk/billing/messages` | `usageMessagesFor(locale)`, the texts of both in English and French |
| `@emk/billing/styles.css` | Tells Tailwind where the classes of both are |
| `@emk/billing/core/plans`, `/server/*`, `/stripe/*`, `/ui/plan-cards`, `/ui/subscription-panel` | [Subscriptions](#subscriptions) |

`core/`, `server/` and `messages/` import no package. A `SupabaseClient` is a `BillingClient`, also with the generated types of a database. Only `ui/` needs `react` and `use-intl`, which the app installs.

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

`emk-billing check` finds a copy that is missing or changed. Add it to the lint script of the app, beside `emk-accounts check`. Both commands work as [described for `@emk/accounts`](../accounts/README.md#copy-the-sql).

Then set the allowance for every organization in a migration of your own. Without it, no operation can be reserved or booked:

```sql
select public.set_billing_defaults(1000, 'stop'); -- or 'warn'
```

## Who may do what

| Role | The tables | Functions |
|---|---|---|
| `anon` | nothing | none |
| `authenticated` | nothing | `usage_summary` and `subscription_summary`, with a row only for a member of the organization |
| `service_role` | read | `set_billing_defaults`, `set_billing_account`, `grant_credits`, `reserve_usage`, `settle_usage`, `release_usage`, `record_usage`, `billing_schema_differences`, and for [subscriptions](#subscriptions) `find_billing_customer`, `save_billing_customer`, `replace_billing_customer`, `start_subscription_sync`, `apply_subscription`, `billing_customers_after`, `withdraw_credits` |

The ledger also holds the real cost of an operation. It is internal, and `usage_summary` does not give it.

## Life cycle of an operation

An operation is one paid request, such as a model call. The server chooses its key, for example a UUID. The key is unique in the organization.

| Call | When | What it does |
|---|---|---|
| `reserve_usage` | Before the request | Holds the most credits that it can cost. With `stop` and too few credits left, `is_reserved` is false and nothing is written: do not start the request |
| `settle_usage` | After the request | Replaces the reservation by a row in the ledger, with the real credits and cost |
| `release_usage` | After a request that cost nothing | Gives the reserved credits back |
| `record_usage` | After a request without a reservation | Adds the row in the ledger. For an app that only warns. A reservation with the same key ends |

The functions wait as long as the client does. A Supabase client has no limit of its own, so give it one. Use it only on a server, because it has the key of `service_role`:

```ts
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(3_000) }) },
});
```

The limit is for one call. `settleUsage` can make two, so here it takes at most 6 seconds.

```ts
import { releaseUsage, reserveUsage, settleUsage } from "@emk/billing/server/operations";

const operation = { organizationId, operationKey: crypto.randomUUID() };

const reservation = await reserveUsage(supabase, {
  ...operation,
  workspaceId, // or null
  userId, // or null
  feature: "summary",
  credits: 40, // the most that it can cost
  validSeconds: 600, // longer than the request can take, at most one day
});
if (reservation.kind === "failed") return notChecked(reservation.code);
if (reservation.kind === "refused") return limitReached(reservation.creditsLeft);

// The paid request. When it fails and cost nothing: await releaseUsage(supabase, operation)

await settle({
  ...operation,
  credits: 13,
  costMicros: 12_300, // or null when it is not known
  details: { model: "small" },
});
```

The money is spent then, so `settle` tries more than once:

```ts
import { settleUsage, type UsageResult } from "@emk/billing/server/operations";
import { setTimeout as sleep } from "node:timers/promises";

/** The same call would fail again: a wrong value, no organization, or no reservation. */
const FINAL_CODE = /^(22|23)|^P0002$/;

async function settle(result: UsageResult): Promise<void> {
  let code: string | null = null;
  for (const wait of [0, 1_000, 3_000]) {
    await sleep(wait);
    const answer = await settleUsage(supabase, result);
    if (answer.kind === "settled") return;
    code = answer.code;
    if (code !== null && FINAL_CODE.test(code)) break;
  }
  logNotSettled(result, code);
}
```

None of these functions throws. An answer `failed` has the `code` of the [error](#errors), or a code of the Supabase API, which starts with `PGRST`. The code is null when no answer came in time or it had another shape. Then the call may have worked.

- **Repeat `settleUsage` after every failure** except `23503`, `P0002`, `23514` and the codes that start with `22`, such as `22023` and `22P02`. There the same call fails again. Repeating is always safe, because a key is booked once. A failed call can have waited too long for a lock: it ends with `57014`, nothing is booked, and the next call works.
- **An operation that is not settled** keeps its reservation, so it can still be settled later, also after the reservation expired.
- **`releaseUsage`** can be repeated in the same way.
- **After a failed `reserveUsage`** with the code null, call `releaseUsage`, or the credits can stay reserved until the reservation expires.

`record_usage` and the functions that set limits and grant credits have no TypeScript. Call them in SQL or with `supabase.rpc`.

- **More than was reserved** is booked in full, also above the limit. Only the next reservation is refused.
- **After the time of a reservation** its credits are free again. A late `settle_usage` still books, because the money was spent.
- **`release_usage` at the same time as `reserve_usage`** for the same key waits for it, and then releases the reservation.
- **With `warn`** `reserve_usage` never refuses. The credits left are never below 0.
- **Calls at the same time** for one organization run one after the other, so they never reserve more than there is. Organizations do not wait for each other. A call holds its lock until the end of its transaction, so never keep one open during the request.

### Errors

A call that fails changes nothing.

| Code | Meaning |
|---|---|
| `22P02` | An id is not a UUID, or credits or a cost are not a whole number |
| `22023` | An amount is too large, a reservation is not for 1 second to 1 day, or the end of prepaid credits is infinity. In `settle_usage` and `record_usage` also negative or missing credits |
| `23502` | A key, a feature or a reason is missing. In `reserve_usage` and `grant_credits` also the credits |
| `23503` | The organization or the person does not exist, or the workspace is not in the organization |
| `23505` | `reserve_usage`: the key was used already |
| `23514` | `reserve_usage` and `grant_credits`: the credits are 0 or less. `record_usage` and `settle_usage`: the cost is negative |
| `25001` | The transaction has another isolation level than `read committed` |
| `42501` | The client has the wrong role. `usage_summary` and `subscription_summary` need a signed-in person, all others `service_role` |
| `55000` | `set_billing_defaults` was never called |
| `57014` | The call took longer than the database allows, for example because it waited for a lock. The same call can work later |
| `P0002` | `settle_usage`: there is no reservation, for example because it was released |

## Allowance, prepaid credits and months

- **The month** is the calendar month in UTC, for every organization. An operation belongs to the month in which it was reserved, also when it ends after midnight. `record_usage` always counts for the month of the call, also when the key was reserved before.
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

A member reads the usage with `readUsageSummary(supabase, organizationId)`, with the client of the signed-in person. `summary` is null for a person who is not a member, and before the defaults are set. Without a signed-in person, the answer is `failed` with the code `42501`.

It calls `usage_summary`, which has one row: `on_limit`, `monthly_credits`, `used_credits`, `used_prepaid_credits`, `reserved_credits`, `prepaid_credits_left`, `credits_left`, `resets_at` and `prepaid_expires_at`, the next end of prepaid credits that are left. The guest of a workspace gets no row.

## Subscriptions

An organization can have one monthly plan. Stripe hosts the payment page and the page to change or cancel. Install `stripe` 23.4 or later beside this package.

**Credits are paid in advance.** Each invoice gives the credits of its month once, as prepaid credits that end one day after the month. Only money counts: an invoice that is open, or that a customer balance or a credit note covered, gives none, and one that was paid in part gives that part. A late payment gives a whole month from its day. For an app that never pays for work before its customer did, set the defaults to `0` and `'stop'`, and call `reserveUsage` before each paid request.

```ts
import { checkPlans } from "@emk/billing/core/plans";

export const PLANS = checkPlans([
  { key: "small", productId: "app_small", lookupKey: "app_small_month", amount: 900, currency: "usd", credits: 40_000 },
]);
```

A subscription finds its plan through `productId`, so a customer with an old price keeps the plan. `credits: 0` is a plan without credits.

| Function | When |
|---|---|
| `setUpPlans` in `stripe/setup-plans` | Once for each mode, and after a change of a price. Makes the products and prices in Stripe |
| `startCheckout` | A person chooses a plan. The app first checks that the person may pay for the organization |
| `openPortal` | The person changes the plan or the card, or cancels |
| `readStripeWebhook`, then `syncCustomer` | Stripe calls. Answer 500 after `failed`, so that Stripe calls again |
| `syncCustomer` | The person comes back from the payment page |
| `syncAll` | Once a day, for lost events. `strangers` pay without an organization: look at them |
| `findCustomer` before and `endCustomer` after | The deletion of an organization |

```ts
import { syncCustomer } from "@emk/billing/server/sync-customer";
import { readStripeWebhook } from "@emk/billing/stripe/read-webhook";
import { isLiveKey } from "@emk/billing/stripe/stripe-client";
import { createStripeProvider } from "@emk/billing/stripe/stripe-provider";

const provider = createStripeProvider({ secretKey, managedPayments: true });

export async function POST(request: Request): Promise<Response> {
  // From the key: a test payment must never count as a real one.
  const isLive = isLiveKey(secretKey) === true;
  // The text as it came. A parsed and written body has another signature.
  const call = { body: await request.text(), signature: request.headers.get("stripe-signature") };
  const webhook = readStripeWebhook(call, { webhookSecret, isLive });
  if (webhook.kind === "refused") return new Response(null, { status: 400 });
  if (webhook.kind === "ignored") return new Response(null, { status: 200 });
  const answer = await syncCustomer({ client: supabase, provider, plans: PLANS }, webhook.customerId, new Date());
  // Somebody pays twice, or for an organization that is gone. Log the id, and look at it in Stripe.
  if (answer.kind === "unknown_customer" || (answer.kind === "synced" && answer.hasDuplicates)) report(webhook.customerId);
  return new Response(null, { status: answer.kind === "failed" ? 500 : 200 });
}
```

- **In Stripe,** choose the events of `STRIPE_EVENTS` for the webhook, and limit customers to one subscription. In the portal, invoice a change to a higher plan at once, and let a change to a lower plan wait until the end of the period. Otherwise the customer gets a balance, which later covers invoices without new credits.
- **A change of the plan** during a month gives the part of the new credits that its payment is of the full price.
- **A payment that fails** keeps the plan while Stripe tries again (`past_due`), but gives no new credits.
- **A full refund or a dispute** ends the credits of the invoice that are left. The webhook brings a refund, and the daily run a dispute. After a refund of a part, or a dispute that you won, change the credits by hand with `withdraw_credits` or `grant_credits`.
- **Test and live** never share a database. A test payment would give real credits.
- **One Stripe account for each app.** Otherwise `syncAll` reports the customers of the other app as strangers.

## Show the usage

The app imports the styles after Tailwind CSS 4 and a theme. With the theme of `@emk/ui-kit`:

```css
@import "tailwindcss";
@import "@emk/ui-kit/theme.css";
@import "@emk/billing/styles.css";
```

An own theme sets these colors with `@theme`:

| Color | Used for |
|---|---|
| `--color-foreground` | Texts |
| `--color-muted-foreground` | Labels and dates |
| `--color-muted` | The track of the bar and the background of the notice |
| `--color-border` | The border of the notice |
| `--color-primary` | The bar |
| `--color-destructive` | The bar when nothing is left |
| `--text-color-destructive` | The same bar, when it is set. Without it, `--color-destructive` counts. For a dark page, choose a red with a contrast of 3:1 or more to the track and the page |

The app gives the texts under the name `usage`. The components run in the browser:

```tsx
"use client";

import type { UsageSummary } from "@emk/billing/core/usage-summary";
import { usageMessagesFor } from "@emk/billing/messages";
import { UsagePanel } from "@emk/billing/ui/usage-panel";
import { IntlProvider } from "use-intl";

export function Credits({ summary, now }: { summary: UsageSummary; now: Date }): React.JSX.Element {
  return (
    <IntlProvider locale="en" messages={{ usage: usageMessagesFor("en") }}>
      <h1>Credits</h1>
      <UsagePanel summary={summary} now={now} />
    </IntlProvider>
  );
}
```

- **`UsagePanel`** has no title. It shows what counts against the allowance, the credits left, reserved and prepaid credits when there are any, the dates, and the notice.
- **`UsageNotice`** shows nothing until at most 20% are left. An app can put it above its pages, with a link as `children`: `<UsageNotice summary={summary} now={now}><a href="/usage">Show usage</a></UsageNotice>`. The panel holds it already.
- **Days are in UTC**, as the months are, in every time zone. A day of another year has its year. `now` decides which year that is. An app that renders on a server passes the time of the server to the browser, so both render the same text.
- **Without a monthly allowance** neither says anything about new monthly credits. An organization with only prepaid credits also gets no early notice: the summary does not say how many credits it once bought, so there is nothing that 20% could be compared with. The notice comes when nothing is left.
- With `next-intl`, the version of `use-intl` must be the one that `next-intl` uses, or the components find no texts.

## Rules for a server

- **Isolation level.** `reserve_usage`, `settle_usage`, `record_usage`, `grant_credits` and `set_billing_account` need `read committed`, the default. With another level they fail with `25001`, because two operations at the same time could use the same credits.
- **Largest amounts.** The credits of one operation, one grant and one allowance are at most 1,000,000,000,000. The cost of one operation is at most as many micros, a million US dollars. A larger amount fails with `22023` and changes nothing.
- **A key is used once.** `reserve_usage` with a key that is reserved or in the ledger always fails with `23505`, also when too few credits are left. Repeated calls of `settle_usage`, `release_usage` and `record_usage` change nothing.
- **Try `settle_usage` once more after `23503`.** It can fail with this code when the workspace is deleted at the same moment. The reservation stays, and the second call books it without the workspace. When the second call fails with `23503` too, the organization is gone. `settleUsage` does this itself, so a server that uses it must not.
- **`reserveUsage` is not repeated after `23503`.** The organization, the workspace or the person is gone, and a second call would fail too. Nothing was paid yet, so do not start the request.
- **`record_usage` for a workspace or a person that is gone** fails with `23503` and books nothing. The caller decides: it can call again with the same key and null for both, and the operation then counts for the organization alone.
- **The deletion of an account.** Before an app deletes an account, it locks the person and then the organization with `for update`. Without that, a call at the same moment can end in `40P01`. The call or the deletion then changed nothing and can be repeated.
- **A new month and open reservations.** An operation counts for the month in which it was reserved. While it is open, its reservation also holds credits of the new month.
- **An expired reservation** holds no credits any more, but its row stays, as a trace of a process that died. It can still be settled or released. Nothing deletes such rows.

## Find differences

Call this in the database tests of the app, as `service_role`. No row means that the tables and functions are as released:

```sql
select * from public.billing_schema_differences();
```

It compares the tables with their columns, constraints, indexes, triggers, rules, policies, row security and rights, and the functions with their parameters, defaults, settings, text and rights. It also reports foreign keys that are turned off, an unlogged table, a table that inherits from one of these, a second function with the name of one of these, and a table or function that belongs to another role than the others.

An app may add only indexes that are not unique.
