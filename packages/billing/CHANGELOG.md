# Changelog

## 0.1.0

First release

- `0001_billing.sql`: a monthly allowance of credits for each organization, prepaid credits, reservations, a ledger of paid operations, and `billing_schema_differences`. Needs the tables of `@emk/accounts` and Postgres 17
- `core/credits`: converts a cost into credits
- `core/usage-summary`: the usage of an organization and how close it is to its limit
- `server/`: `reserveUsage`, `settleUsage`, `releaseUsage` and `readUsageSummary`, for any Supabase client. They check every answer and never throw. `settleUsage` tries once more when the workspace is deleted at the same moment
- `ui/`: `UsagePanel` with the credits of the month, and `UsageNotice`, one line when few credits or none are left. Their texts are in `messages`, in English and French, and `styles.css` names their classes. `react` and `use-intl` are optional peers
- The command `emk-billing`: `copy` puts the SQL into the migrations of an app, and `check` finds a changed or missing copy
