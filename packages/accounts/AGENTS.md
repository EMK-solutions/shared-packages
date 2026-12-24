# AGENTS.md — @emk/accounts

## Overview

The organizations, workspaces and roles that several apps share.

```
core/       # The roles (roles.ts) and what each may do (account-access.ts)
cli/        # The command emk-accounts, which copies the SQL into an app and checks the copies
sql/        # The released SQL. The build copies it to dist/sql/
```

## Key Rules

The package ESLint config enforces rules 1 to 4.

1. No React, framework, Supabase client, other workspace package, or file outside the package.
2. `core/` imports no package and no other folder. Its tests may import `vitest`.
3. `cli/` imports only `node:` modules and its own files. Its tests may import `vitest`.
4. `__tests__/` holds the tests that need a database. They import `pg`, `vitest`, `node:` modules and the files of this package.
5. Unknown role text grants nothing.
6. A role gives no right to the data of an app. A rule about such data belongs in the app.
7. Imports inside the package are relative. Outside code imports `@emk/accounts/<path>`. Run `pnpm sync:exports` after you add, move or delete a file.
8. The packages here use the TypeScript source, apps the built files. Pack only with `pnpm pack`. See [Packed packages](../../AGENTS.md#packed-packages).

## Commands

```bash
pnpm --filter @emk/accounts test
pnpm --filter @emk/accounts typecheck
```
