# AGENTS.md — @emk/accounts

## Overview

The organizations, workspaces and roles that several apps share.

```
core/       # The roles (roles.ts) and what each may do (account-access.ts)
cli/        # The command emk-accounts. It passes the name and the SQL folder to the shared command
sql/        # The released SQL. The build copies it to dist/sql/
__tests__/  # The database tests (database/) and their helpers (testing/)
```

The code of the command and the helpers for a test database are in [`packages/sql-tools`](../sql-tools/AGENTS.md). The build copies the command into `dist/sql-tools/`.

## Key Rules

The package ESLint config enforces rules 1 to 4.

1. No React, framework, Supabase client, or file outside the package. No other workspace package except `@emk/sql-tools`, and only in `cli/` and `__tests__/`.
2. `core/` imports no package and no other folder. Its tests may import `vitest`.
3. `cli/` imports only `node:` modules, `@emk/sql-tools/cli/` and its own files. Its tests may import `vitest`.
4. `__tests__/` holds the tests that need a database. They import `pg`, `vitest`, `node:` modules, `@emk/sql-tools/testing/` and the files of this package.
5. Unknown role text grants nothing.
6. A role gives no right to the data of an app. A rule about such data belongs in the app.
7. Imports inside the package are relative. Outside code imports `@emk/accounts/<path>`. Run `pnpm sync:exports` after you add, move or delete a file.
8. The packages here use the TypeScript source, apps the built files. Pack only with `pnpm pack`. See [Packed packages](../../AGENTS.md#packed-packages).

## SQL rules

1. **A released file never changes**, also not a comment. Apps compare their copies with it. A change is a new file with the next number, such as `0002_<what>.sql`.
2. A later file starts with a call of `accounts_schema_differences()` and stops when it returns a row. Then it makes its changes, replaces that function with the new definition, and calls it again. A row at the end stops the file too.
3. A file needs one transaction, so that an error undoes all of it. It stops without one, as `0001_accounts.sql` does.
4. No `if not exists` on a table, index, policy or trigger. A file runs once, and a second run must fail. `create or replace` is only for a function that an earlier file here created.
5. The lock key of `ensure_personal_workspace`, `hashtext(p_user_id::text)`, never changes. Apps take the same lock, for example before they delete an account.
6. `accounts_schema_differences()` holds one checksum, that of the body of `ensure_personal_workspace`. When you change that body, run `pnpm test:db`: the error shows the new value.
7. Every function sets its `search_path`. No function that takes the id of a person may be executed by `anon` or `authenticated`.
8. SQL names no app, and holds nothing that only one app needs.

## Commands

```bash
pnpm --filter @emk/accounts test
pnpm --filter @emk/accounts typecheck
pnpm test:db         # In the root folder. The database tests, see "Database tests" there
pnpm test:packages   # In the root folder. Also tries the installed command and compares the packed SQL
```
