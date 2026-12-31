# Changelog

## 0.2.0

Subscriptions with Stripe

- `0002_payments.sql`: the customer of an organization and the state of its subscription, `subscription_summary` for its members, `replace_billing_customer`, and `withdraw_credits`. Copy it with `emk-billing copy`. It changes no table that exists
- `core/plans`, `core/subscription-state`, `core/paid-credits`: the plans of the app, which status gives a plan, and the credits of a paid invoice
- `server/`: `startCheckout`, `openPortal`, `syncCustomer`, `syncAll` and `endCustomer`. They work with any `PaymentProvider`
- `stripe/`: the provider for Stripe, the check of a webhook, and `setUpPlans`. `stripe` 23.4 is an optional peer
- `ui/`: `PlanCards` and `SubscriptionPanel`, with their texts in `messages/payments`
- `UsagePanel` shows no bar for an organization with only prepaid credits

## 0.1.0

First release

- `0001_billing.sql`: a monthly allowance of credits for each organization, prepaid credits, reservations, a ledger of paid operations, and `billing_schema_differences`. Needs the tables of `@emk/accounts` and Postgres 17
- `core/credits`: converts a cost into credits
- `core/usage-summary`: the usage of an organization and how close it is to its limit
- `server/`: `reserveUsage`, `settleUsage`, `releaseUsage` and `readUsageSummary`, for any Supabase client. They check every answer and never throw. `settleUsage` tries once more when the workspace is deleted at the same moment
- `ui/`: `UsagePanel` with the credits of the month, and `UsageNotice`, one line when few credits or none are left. Their texts are in `messages`, in English and French, and `styles.css` names their classes. `react` and `use-intl` are optional peers
- The command `emk-billing`: `copy` puts the SQL into the migrations of an app, and `check` finds a changed or missing copy
