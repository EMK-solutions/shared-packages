# AGENTS.md — @emk/auth

## Overview

The sign-in code that the website and the workflows SPA share. Why one package: [WF-053 Shared sign-in](../../docs/workflows/decisions/WF-053-shared-sign-in.md). How sign-in behaves: [Sign-in and account](../../docs/workflows/specs/workspace/sign-in-and-account.md).

```
core/       # Site config type, the check of an offered provider (offered-methods.ts), return-address check, auth URLs, email links, email codes (email-code.ts), error keys, cookie options
browser/    # Browser client factory, removal of the stored session
server/     # Server client factory
actions/    # createAuthActions, createAccountActions (ways to log in of a signed-in person), signOut
messages/   # en.json, fr.json, index.ts
ui/         # The log-in card with the two steps of a code (email-code-request.tsx, email-code-entry.tsx, use-email-code.ts) and the email link panels, "use client". No password form: nobody has a password
styles.css  # The @source lines: where Tailwind finds the classes of the forms
```

## Key Rules

The package ESLint config enforces rules 1 to 5.

1. Only `ui/` imports another workspace package, and only `@emk/ui-kit/ui/*` and `@emk/ui-kit/lib/*`. No other folder imports `ui/`, so the logic works in an app without `@emk/ui-kit`. No Next.js, `next-intl`, router, `@/*`, Jobs or media import.
2. `core/` imports no package and no other folder.
3. `ui/` does not import `@supabase/*`.
4. Only `browser/` and `server/` import `@supabase/ssr`.
5. `actions/` imports only types from `@supabase/supabase-js`.
6. Test files may also import the test tools.
7. Check every `next` value with `resolveSafeNext` or `returnAddress` before a redirect. Never test it with string prefixes: URL parsers drop tabs and newlines. Both refuse `/api/` and `/auth/` paths. A flow that goes on to a sign-in page takes it from `config.paths`, not from `next`.
8. Never log an email address, a code from an email, or a token.
9. Imports inside the package are relative. Outside code imports `@emk/auth/<path>`. Run `pnpm sync:exports` after you add, move or delete a file.
10. An app that renders the forms imports the theme of `@emk/ui-kit` and then `styles.css` of this package in its stylesheet. The theme brings the colors and the classes of the controls, `styles.css` the classes of the forms.
11. The app installs the peers itself: `react`, `use-intl` and `@supabase/supabase-js`, and `@emk/ui-kit` when it renders the forms. With `next-intl`, the version of `use-intl` must be the one that `next-intl` uses, or the forms find no texts. A peer is also a `devDependency` here.
12. A site names its sign-in methods in its own config (`providers`, `emailSignIn`). The actions that start a sign-in or connect a provider refuse any other method with `methodNotOffered`, before a call to Supabase. They run in the browser, so this protects against a mistake. The settings of the Supabase project are the lock.
13. The apps here use the TypeScript source. The package file holds only `dist/`, which tsdown builds when you pack. Pack only with `pnpm pack`: `npm pack` keeps the `exports` that point at the source. See [Packed packages](../../docs/engineering/rules/testing.md#packed-packages).

## Commands

```bash
pnpm --filter @emk/auth test
pnpm --filter @emk/auth typecheck
pnpm test:packages                # Both shared packages, packed and installed in empty apps
```
