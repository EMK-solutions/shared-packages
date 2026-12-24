# Changelog

## Unreleased

- The internal files under `cli/` are no longer exported. Only `cli/emk-accounts` is left, for the command

## 0.1.0

First release

- The roles of organizations and workspaces, and what each may do
- `0001_accounts.sql`: the four account tables, who may read them, `ensure_personal_workspace` and `accounts_schema_differences`. It works on a new database, and on one that has the same tables already. Needs Postgres 17
- The command `emk-accounts`: `copy` puts the SQL into the migrations of an app, and `check` finds a changed or missing copy
