# AGENTS.md — @emk/ui-kit

## Overview

The base controls and the theme that several products share. It is a package of its own, so an app can use the controls without sign-in, and all products get the same look.

```
ui/         # Button, Input, DropdownMenu, Sheet, Separator, Skeleton, Tooltip
lib/        # cn: joins class names, the last of two that clash wins
theme.css   # The dark variant, the color and radius tokens with their light and dark values, and the @source of ui/
motion.css  # The entry and exit animations of the menu, the sheet and the tooltip
```

It knows nothing about sign-in, workflows, texts or a framework. `Button`, `Input` and `Skeleton` work in a server component, so they have no `"use client"`. The others need it.

## Key Rules

The package ESLint config enforces rule 1.

1. No import of another `@emk/*` package, `@supabase/*`, `use-intl`, Next.js, a router, or a file outside the package.
2. `theme.css` sets variables only. Its only selectors are `:root` and `.dark`. The page background, the pointer cursor, and hover on touch belong to the app. Animations are in `motion.css`, which an app imports when it needs them.
3. Every border names its color, such as `border-border`. Tailwind 4 draws a border without one in the color of the text. `scripts/package-styles.test.ts` checks it.
4. Every token is a contract with other products: a rename or a removal is a breaking version. A color that only one product uses stays there.
5. Outside code imports `@emk/ui-kit/<path>`. Run `pnpm sync:exports` after you add, move or delete a file.
6. The packages here use the TypeScript source, apps the built files. The package file holds only `dist/`, which tsdown builds when you pack. Pack only with `pnpm pack`: `npm pack` keeps the `exports` that point at the source. See [Packed packages](../../AGENTS.md#packed-packages).

## Use in an app

```css
@import "tailwindcss";
@import "@emk/ui-kit/theme.css";
```

The theme also brings the classes of the controls. An app with a menu, a sheet or a tooltip also imports `@emk/ui-kit/motion.css`. A dark page has the class `dark` on a parent element, such as `html`.

```tsx
import { Button } from "@emk/ui-kit/ui/button";
```

## Commands

```bash
pnpm --filter @emk/ui-kit test
pnpm --filter @emk/ui-kit typecheck
pnpm test:packages                  # All packages, packed and installed in empty apps
```
