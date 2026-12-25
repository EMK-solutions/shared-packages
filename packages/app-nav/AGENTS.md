# AGENTS.md — @emk/app-nav

## Overview

The left navigation panel and the frame around a page. The app describes its navigation as data, and the panel draws it.

```
index.ts    # The public API. No "use client", so a server component can import it
panel/      # AppShell and its parts: the state of the panel (use-sidebar-style.tsx, panel-edge-toggle.ts), where the
            # layout is stored (use-preference-store.ts) and its cookies (sidebar-cookies.ts), the active destination
            # (app-panel-matching.ts), sections, a destination with its child list and the content of the app
            # (destination-row.tsx), what is unfolded (use-expanded.ts), the page header
ui/         # The sidebar controls, split from one shadcn/ui file. sidebar.tsx exports them all
hooks/      # useIsMobile
styles.css  # The @source lines: where Tailwind finds the classes of the panel
```

## Key Rules

The package ESLint config enforces rules 1 and 2.

1. No import of a translation package, a router, a framework, or a sign-in package. The app passes its texts, its link and the current path. From this repository, only `@emk/ui-kit/ui/*` and `@emk/ui-kit/lib/*`.
2. `ui/` and `hooks/` do not import `panel/`.
3. The panel looks right in an app without styles for its elements. `scripts/package-styles.test.ts` checks the borders.
   - Every border names its color, such as `border-border`. Tailwind 4 draws a border without one in the color of the text.
   - Every button has `cursor-pointer`.
   - A control that appears on hover is hidden only with `[@media(hover:hover)]:`. A touch screen has no hover, so it always shows there.
   - `styles.css` has no rule for an element.
4. `index.ts`, `sidebar-cookies.ts` and `sidebar-preferences.ts` have no `"use client"`, because a server reads the stored layout with them. `pnpm test:packages` tries this in a Next.js app.
5. The names of the cookies are a contract: a rename loses the layout that people stored. Every name starts with the prefix of the app. With `writePreferences`, the app stores the layout, and the panel writes no cookie.
6. The panel has one open state, in `use-sidebar-style.tsx`. `ui/sidebar-provider.tsx` holds only the sheet of a narrow screen, and nothing on a narrow screen changes the stored layout.
7. A hidden panel is `inert`. When it hides with the focus inside, or the sheet closes, the focus goes to the toggle in the header, unless the page has it already. When a control outside shows the panel, the focus goes to the toggle in the panel (`use-panel-focus.ts`). The toggle in the header is always rendered, and CSS hides it beside a shown panel.
8. Imports inside the package are relative. Outside code imports `@emk/app-nav`. Run `pnpm sync:exports` after you add, move or delete a file.
9. The app installs the peers itself: `@emk/ui-kit`, `react` and `react-dom`. A peer is also a `devDependency` here.
10. The packages here use the TypeScript source, apps the built files. Pack only with `pnpm pack`. See [Packed packages](../../AGENTS.md#packed-packages).
11. No click inside the content of an app changes the panel, because the panel cannot know which click chooses an item. The app calls `useAppPanelItemSelect` for that one. The element around the content (`destination-row.tsx`) has no `overflow` class: the panel is the only scroll area.

## Commands

```bash
pnpm --filter @emk/app-nav test
pnpm --filter @emk/app-nav typecheck
pnpm test:packages                   # All packages, packed and installed in empty apps
```
