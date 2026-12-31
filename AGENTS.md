# AGENTS.md

The rules of this repository, for every developer and every AI agent. Each package adds its own in `packages/<name>/AGENTS.md`. Read that file before you change the package.

## What this is

A pnpm workspace with packages that several apps install from GitHub releases:

| Package | Holds | Needs |
|---|---|---|
| `packages/ui-kit` (`@emk/ui-kit`) | Base controls such as `Button`, `DropdownMenu` and `Sheet`, `cn`, the theme | nothing from here |
| `packages/auth` (`@emk/auth`) | Sign-in with Supabase: the logic and the forms | `@emk/ui-kit`, only for the forms. An optional peer |
| `packages/app-nav` (`@emk/app-nav`) | The left navigation panel and the frame around a page | `@emk/ui-kit`, a peer |
| `packages/accounts` (`@emk/accounts`) | The roles of organizations and workspaces and their rules, the SQL of the account tables, and a command that copies it into an app. No React | nothing from here |
| `packages/billing` (`@emk/billing`) | Usage, limits and the plan of an organization: credits, a monthly allowance, prepaid credits, a ledger and subscriptions, as SQL with a command that copies it into an app, the server functions, the connection to Stripe, and panels | nothing from here. `stripe` only for `stripe/`, an optional peer. Its SQL needs the tables of `accounts` |
| `packages/sql-tools` (`@emk/sql-tools`) | The command and the test helpers of the packages with SQL. Not released, copied into the packages that use it | nothing from here |

`ui-kit` and `sql-tools` import no other package from here. `accounts` and `billing` import `sql-tools`, only in `cli/` and in tests. `auth` and `app-nav` do not import each other, and no package imports `accounts` or `billing`. Each package except `sql-tools` has its own version, changelog and release.

## This repository is public

- No secret, no key, no real address of a person or a test site, and no path of your computer. This is true for code, tests, commit messages and pull requests. Test addresses end in `example.com` or `.example`.
- Do not name a private project or repository, and do not link to one.
- What is pushed once stays public. Read your diff before you push.

## Commands

Node 24 and pnpm. The version of pnpm is in `package.json`.

```bash
pnpm install
pnpm check           # Lint, types and tests. Run it before every commit
pnpm test:db         # Tests the SQL in a database. Needs Docker. See "Database tests"
pnpm test:stripe     # Tests the calls of Stripe against a fake server. Needs Docker, no account
pnpm test:packages   # Packs the packages and tries them in empty apps. See "Packed packages"
pnpm sync:exports    # Writes the exports maps. Run it after you add, move or delete a file
```

For every pull request, GitHub runs three jobs at the same time:

| Job | Runs |
|---|---|
| `code` | `pnpm check` |
| `packages` | `pnpm test:packages` |
| `database` | `node scripts/release/check-released-sql.mjs`, `pnpm test:db`, then `pnpm test:stripe` |

A last job, `check`, passes only when all three did. `main` takes only pull requests that pass it, as squash merges. The rule of `main` names this job, so do not rename it.

## Code style

- TypeScript is strict. Never use `any`. Every function has typed parameters and an explicit return type.
- At most 200 code lines in a `.ts` file and 300 in a `.tsx` file. Tests have no limit.
- A name that is unused on purpose starts with `_`.
- Each test is next to its source: `foo.ts`, `foo.test.ts`.
- Do not disable a lint rule. The import rules of a package keep its parts separate.

## Database tests

`pnpm test:db` needs Docker. `scripts/database/run.mjs` starts a Postgres in a container of its own, on a free port that Docker chooses, and runs the script `test:db` of every package that has one. At the end it stops this container, also after a failure and after Ctrl+C. It never touches another container or database.

`pnpm check` runs no database test and needs no Docker.

### Tests against stripe-mock

`pnpm test:stripe` starts [stripe-mock](https://github.com/stripe/stripe-mock) in a container of its own and runs the script `test:stripe` of every package that has one. stripe-mock refuses a request that does not fit the Stripe API. It keeps nothing, so a pass says that the requests are valid, not that a payment works. The image is pinned by its digest in `scripts/stripe/run.mjs`. Update it together with `stripe`.

### Released SQL

A file in `packages/<name>/sql/` never changes after its release, also not a comment. `node scripts/release/check-released-sql.mjs` compares each file with every release tag of its package, and fails when one is changed, renamed or gone. A new file is fine. It needs a clone with the full history and all tags. Get them first with `git fetch --tags`.

## Packed packages

Inside this repository, the packages use the TypeScript source. Apps get built files: `prepack` runs tsdown, which writes JavaScript and types into `dist/`, and `publishConfig.exports` replaces `exports`.

- **Pack only with `pnpm pack`.** `npm pack` keeps the `exports` that point at the source, and the `workspace:` ranges.
- `private: true` stays in every package. It only stops an accidental publish to npm.
- `scripts/exports-map.mjs` writes both exports maps from the files. Do not edit them by hand.

`pnpm test:packages` checks what an app gets. It installs the package files in three empty apps in the system temp folder and checks:

- The package files are complete: JavaScript and types for every module, the SQL files byte by byte, `"use client"` kept, no tests and no source files.
- The sign-in logic, the account roles and the server functions of `billing` load in plain Node without `@emk/ui-kit`.
- The installed commands `emk-accounts` and `emk-billing` copy their SQL into the migrations of an app, one after the other, and both `check` commands accept the copies.
- A Vite app and a Next.js app build with the panel, the log-in card and the usage of `billing` in it, and every class of the page has a rule in the CSS. The first HTML shows the panel in the layout that a cookie holds. In Next.js, a server component reads it.

It takes about a minute and needs the network. The empty apps have no lockfile, so a new release of Next.js or Vite can break it without a change here. The folder is deleted at the end. It stays after a failure or with `--keep`, and the command prints its path. `--out <folder>` copies the tested package files there. `--from <folder>` tests package files that are already packed.

## Try a change in an app

An app can use a change before its release. It gets the same files as a release would hold.

1. Here, run `pnpm test:packages --out <folder>`. It writes all package files into the folder. Take a new folder each time: the command replaces no file, and pnpm does not read a changed file with the same name again.
2. In the app, add the files to `pnpm-workspace.yaml`, run `pnpm install` and restart the dev server:

   ```yaml
   overrides:
     "@emk/ui-kit": file:<folder>/emk-ui-kit-<version>.tgz
     "@emk/auth": file:<folder>/emk-auth-<version>.tgz
     "@emk/app-nav": file:<folder>/emk-app-nav-<version>.tgz
     "@emk/accounts": file:<folder>/emk-accounts-<version>.tgz
     "@emk/billing": file:<folder>/emk-billing-<version>.tgz
   ```

3. Take the `overrides` out again and run `pnpm install` before you commit in the app.

Do not use `pnpm link`. The app would then have two copies of `react` and `use-intl`, and the forms fail.

## Versions

- Below 1.0, a breaking change raises the middle number, everything else the last one.
- A renamed or removed theme token, entry point, text key or config field is a breaking change.
- `auth` and `app-nav` ask for the version of `ui-kit` in this repository: `workspace:^` becomes, for example, `^0.1.1`, which excludes 0.2.0. So a breaking release of `ui-kit` needs a release of both after it. `accounts` and `billing` need no other package from here. The SQL of `billing` needs the tables of `accounts` in the database.

## Release a version

1. In the pull request of the change, raise the version in the `package.json` of the package, and add a section `## <version>` at the top of its `CHANGELOG.md`.
2. Merge it.
3. Tag the merge commit on `main` and push the tag. Release `ui-kit` first and check it before you tag `auth` or `app-nav`. `accounts` and `billing` wait for none of them.

   ```bash
   git switch main && git pull
   git tag ui-kit-v0.1.0        # or auth-v0.1.0, app-nav-v0.1.0, accounts-v0.1.0, billing-v0.1.0
   git push origin ui-kit-v0.1.0
   ```

4. Check the release: `gh release view <tag> --json isImmutable,assets` shows `true` and one file.

A failed run made no release. First delete the tag, on GitHub with `git push origin :<tag>` and in your clone with `git tag -d <tag>`. Then fix the cause on `main` and tag again. The tag goes first, because the SQL check compares with every tag: while it is there, a corrected SQL file counts as a changed release. A published release is never repaired or replaced: apps store its checksum. Make a new version.

`scripts/release/release-rules.mjs` holds the checks of a tag. A release has three jobs. `pack` compares the SQL with the earlier releases and makes the package file, with the packages of the lockfile only. `test` runs the database tests and tries the file in the empty apps, which have no lockfile, so nothing from that job reaches the release. `release` may write to the repository, so it runs no code from it.

## GitHub Actions

Every action is pinned by its full commit hash, with the version in a comment. To update one, look up the commit of the new version and change both in all workflows:

```bash
gh api repos/actions/checkout/commits/v7.0.1 --jq .sha
```

- Never use `pull_request_target`.
- Pass a value such as a tag name to a script through `env`, never as `${{ }}` inside the script.
