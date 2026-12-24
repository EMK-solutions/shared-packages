# Changelog

## 0.1.0

First release

- `0001_billing.sql`: a monthly allowance of credits for each organization, prepaid credits, reservations, a ledger of paid operations, and `billing_schema_differences`. Needs the tables of `@emk/accounts` and Postgres 17
- `core/credits`: converts a cost into credits
- The command `emk-billing`: `copy` puts the SQL into the migrations of an app, and `check` finds a changed or missing copy
