# AGENTS.md — @emk/ui-kit

## Overview

The base controls and the theme that several products share. It is a package of its own, so an app can use the controls without sign-in, and all products get the same look.

```
ui/         # Button, Input
lib/        # cn: joins class names, the last of two that clash wins
theme.css   # The dark variant, the color and radius tokens with their light and dark values, and the @source of ui/
```

It knows nothing about sign-in, workflows, texts or a framework. The controls work in a server component, so they have no `"use client"`.

## Key Rules

The package ESLint config enforces rule 1.

1. No import of another `@emk/*` package, `@supabase/*`, `use-intl`, Next.js, a router, or a file outside the package.
2. `theme.css` sets variables only. Its only selectors are `:root` and `.dark`. The page background, the pointer cursor, hover on touch and animations belong to the app.
3. Every token is a contract with other products: a rename or a removal is a breaking version. A color that only one product uses stays there.
4. Outside code imports `@emk/ui-kit/<path>`. Run `pnpm sync:exports` after you add, move or delete a file.
5. The packages here use the TypeScript source, apps the built files. The package file holds only `dist/`, which tsdown builds when you pack. Pack only with `pnpm pack`: `npm pack` keeps the `exports` that point at the source. See [Packed packages](../../AGENTS.md#packed-packages).

## Use in an app

```css
@import "tailwindcss";
@import "@emk/ui-kit/theme.css";
```

The theme also brings the classes of the controls. A dark page has the class `dark` on a parent element, such as `html`.

```tsx
import { Button } from "@emk/ui-kit/ui/button";
```

## Commands

```bash
pnpm --filter @emk/ui-kit test
pnpm --filter @emk/ui-kit typecheck
pnpm test:packages                  # Both shared packages, packed and installed in empty apps
```
