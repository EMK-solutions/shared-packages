# Shared packages

Packages that several apps share.

| Package | What it is |
|---|---|
| [`@emk/ui-kit`](./packages/ui-kit/README.md) | Base controls and a theme for Tailwind CSS 4 |
| [`@emk/auth`](./packages/auth/README.md) | Sign-in with Supabase: Google, GitHub and a code by email. The logic and the forms |
| [`@emk/app-nav`](./packages/app-nav/README.md) | The left navigation panel of an app and the frame around its pages |
| [`@emk/accounts`](./packages/accounts/README.md) | Organizations and workspaces for Supabase: the roles with their rules, and the SQL of the tables. No React |
| [`@emk/billing`](./packages/billing/README.md) | Usage, limits and subscriptions for the organizations of `@emk/accounts`: credits, a monthly allowance, a ledger, and plans paid with Stripe, with server functions and panels |

They are not on npm. Each [release](https://github.com/EMK-solutions/shared-packages/releases) has the package file, and an app installs it by its address.

## Install

`ui-kit` alone needs only its own address, `react` and `react-dom`. The log-in forms need all of these. For the panel, see [its own page](./packages/app-nav/README.md#install): it needs `ui-kit` 0.1.1. `accounts` needs only [its own address](./packages/accounts/README.md#install). `billing` needs [the tables of `accounts`](./packages/billing/README.md#install).

With pnpm:

```bash
pnpm add \
  https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.0/emk-ui-kit-0.1.0.tgz \
  https://github.com/EMK-solutions/shared-packages/releases/download/auth-v0.2.0/emk-auth-0.2.0.tgz \
  react react-dom use-intl @supabase/supabase-js
```

With npm:

```bash
npm install \
  https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.0/emk-ui-kit-0.1.0.tgz \
  https://github.com/EMK-solutions/shared-packages/releases/download/auth-v0.2.0/emk-auth-0.2.0.tgz \
  react react-dom use-intl @supabase/supabase-js
```

A release never changes. Use pnpm 10.29.3 or later: older versions do not store the checksum of a file that is installed by address.

The app brings the peers, so it has one copy of each. `accounts` has none:

| Peer | `@emk/ui-kit` | `@emk/auth` | `@emk/app-nav` | `@emk/billing` |
|---|---|---|---|---|
| `react` 19 | yes | yes | yes | only for the panel |
| `react-dom` 19 | yes | | yes | |
| `use-intl` 4 | | yes. With `next-intl`, use the version that `next-intl` uses | | only for the panel, as for `@emk/auth` |
| `@supabase/supabase-js` 2 | | yes | | |
| `@emk/ui-kit` | | only for the forms | yes | |

## Styles

`ui-kit`, `auth`, `app-nav` and the panel of `billing` need Tailwind CSS 4. Import the stylesheets of the packages that the app uses after Tailwind, in this order:

```css
@import "tailwindcss";
@import "@emk/ui-kit/theme.css";
@import "@emk/ui-kit/motion.css"; /* with the panel, a menu, a sheet or a tooltip */
@import "@emk/auth/styles.css";
@import "@emk/app-nav/styles.css";
@import "@emk/billing/styles.css";
```

They tell Tailwind where the classes of the packages are, so the app needs no `@source` line for them.

## Work on the packages

See [AGENTS.md](./AGENTS.md). To report a security problem, see [SECURITY.md](./SECURITY.md).

## Licence

[MIT](./LICENSE)
