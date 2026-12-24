# Shared packages

React packages that several apps share.

| Package | What it is |
|---|---|
| [`@emk/ui-kit`](./packages/ui-kit/README.md) | Base controls and a theme for Tailwind CSS 4 |
| [`@emk/auth`](./packages/auth/README.md) | Sign-in with Supabase: Google, GitHub and a code by email. The logic and the forms |

They are not on npm. Each [release](https://github.com/EMK-solutions/shared-packages/releases) has the package file, and an app installs it by its address.

## Install

`ui-kit` alone needs only its own address and `react`. The log-in forms need all of these.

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

The app brings the peers, so it has one copy of each:

| Peer | `@emk/ui-kit` | `@emk/auth` |
|---|---|---|
| `react` 19 | yes | yes |
| `use-intl` 4 | | yes. With `next-intl`, use the version that `next-intl` uses |
| `@supabase/supabase-js` 2 | | yes |
| `@emk/ui-kit` | | only for the forms |

## Styles

The packages need Tailwind CSS 4. Import both stylesheets after Tailwind, in this order:

```css
@import "tailwindcss";
@import "@emk/ui-kit/theme.css";
@import "@emk/auth/styles.css";
```

They tell Tailwind where the classes of the packages are, so the app needs no `@source` line for them.

## Work on the packages

See [AGENTS.md](./AGENTS.md). To report a security problem, see [SECURITY.md](./SECURITY.md).

## Licence

[MIT](./LICENSE)
