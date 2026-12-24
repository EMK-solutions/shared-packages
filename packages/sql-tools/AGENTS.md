# AGENTS.md — @emk/sql-tools

## Overview

Shared code of the packages here that release SQL. It is never released: the build of such a package copies the command into its own `dist/sql-tools/`, and the test helpers stay in this repository.

```
cli/        # The command emk-<name>: copies the SQL of a package into an app and checks the copies
testing/    # A test database, its roles and people, and running a released file. Used by the database tests
```

## Key Rules

The package ESLint config enforces rules 1 to 3.

1. No workspace package.
2. `cli/` imports only `node:` modules and its own files, because an app gets it without any dependency. Its tests may import `vitest`.
3. `testing/` may also import `pg`.
4. The name of a package comes in as a parameter. No file here names one of them, except as an example.
5. A package passes the path of its own `sql/` folder. In the built files, a path relative to a file here would point to another folder.
6. A package adds `"@emk/sql-tools": "workspace:*"` to its `devDependencies` and imports it only in `cli/` and in tests.
7. A change here reaches an app only with the next release of each package that uses it.

## Commands

```bash
pnpm --filter @emk/sql-tools test
pnpm --filter @emk/sql-tools typecheck
pnpm test:db         # In the root folder. The database tests of the other packages use testing/
```
