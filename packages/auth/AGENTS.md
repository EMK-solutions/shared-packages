# AGENTS.md — @emk/auth

## Overview

The sign-in code that the website and the workflows SPA share. Why one package: [WF-053 Shared sign-in](../../docs/workflows/decisions/WF-053-shared-sign-in.md). How sign-in behaves: [Sign-in and account](../../docs/workflows/specs/workspace/sign-in-and-account.md).

```
core/       # Site config type, the sign-in methods of every site (sign-in-methods.ts), return-address check, auth URLs, email links, email codes (email-code.ts), error keys, cookie options
browser/    # Browser client factory, removal of the stored session
server/     # Server client factory
actions/    # createAuthActions, createAccountActions (ways to log in of a signed-in person), signOut
messages/   # en.json, fr.json, index.ts
ui/         # The log-in card with the two steps of a code (email-code-request.tsx, email-code-entry.tsx, use-email-code.ts) and the email link panels, "use client". No password form: nobody has a password
styles.css  # The @source lines: where Tailwind finds the classes of the forms
```

## Key Rules

The package ESLint config enforces rules 1 to 5.

1. The only workspace imports are `@emk/workflow-ui/ui/*` and `@emk/workflow-ui/lib/*`. No Next.js, `next-intl`, router, `@/*`, Jobs or media import.
2. `core/` imports no package and no other folder.
3. `ui/` does not import `@supabase/*`.
4. Only `browser/` and `server/` import `@supabase/ssr`.
5. `actions/` imports only types from `@supabase/supabase-js`.
6. Test files may also import the test tools.
7. Check every `next` value with `resolveSafeNext` or `returnAddress` before a redirect. Never test it with string prefixes: URL parsers drop tabs and newlines. Both refuse `/api/` and `/auth/` paths. A flow that goes on to a sign-in page takes it from `config.paths`, not from `next`.
8. Never log an email address, a code from an email, or a token.
9. Imports inside the package are relative. Outside code imports `@emk/auth/<path>`. Run `pnpm sync:exports` after you add, move or delete a file.
10. An app that renders the forms imports `styles.css` of this package in its stylesheet. When a form uses another `@emk/workflow-ui/ui/` control, add a `@source` line for it there.

## Commands

```bash
pnpm --filter @emk/auth test
pnpm --filter @emk/auth typecheck
```
