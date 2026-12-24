# @emk/app-nav

The left navigation panel of an app and the frame around its pages. It works with any React 19 framework and any router, and needs no sign-in and no translation package.

- Sections that fold, destinations with icons, and lists below a destination with search and "Browse all"
- An optional selector for the products of an app
- Two layouts, expanded and icons only, and options to float over the page, to close on a click, and to open from the left edge. A person picks them in the panel, and cookies keep them
- A sheet on a narrow screen, and `Ctrl+B` or `Cmd+B`
- A header with the title of the page and a place for its actions

## Install

```bash
pnpm add \
  https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.1/emk-ui-kit-0.1.1.tgz \
  https://github.com/EMK-solutions/shared-packages/releases/download/app-nav-v0.1.0/emk-app-nav-0.1.0.tgz \
  react react-dom lucide-react
```

The examples below take their icons from `lucide-react`. The panel accepts any SVG component.

Import the stylesheets after Tailwind CSS 4, in this order:

```css
@import "tailwindcss";
@import "@emk/ui-kit/theme.css";
@import "@emk/ui-kit/motion.css";
@import "@emk/app-nav/styles.css";
```

`motion.css` animates the menu, the sheet and the tooltips. Without it they appear at once.

The panel needs no styles for elements. The page is the app's own: with dark mode, the app also sets the text color of `body`, for example `@apply bg-background text-foreground`.

## Entry points

| Import | Holds |
|---|---|
| `@emk/app-nav` | `AppShell`, `PageHeaderActions`, `readSidebarPreferences`, `DEFAULT_SIDEBAR_PREFERENCES` and the types. Also `NavSection`, `NavItem` and `ProfileSelector` |
| `@emk/app-nav/panel/*` | The parts of the panel, for example `resolveProfileId` in `panel/app-panel-matching` for an app with several profiles |
| `@emk/app-nav/ui/sidebar` | The controls that the panel is built from |
| `@emk/app-nav/styles.css` | Tells Tailwind where the classes of the panel are |

A server component can import `@emk/app-nav`. The components in it are client components, and `readSidebarPreferences` runs on the server.

## Example: an app with plain links

The panel uses plain links unless the app gives it another link.

```tsx
// main.tsx
import { AppShell, PageHeaderActions, readSidebarPreferences, type AppPanelProfile } from "@emk/app-nav";
import { Button } from "@emk/ui-kit/ui/button";
import { House, Settings } from "lucide-react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const PREFIX = "shop";

const profile: AppPanelProfile = {
  id: "shop",
  label: "Shop",
  sections: [
    {
      id: "work",
      label: "Work",
      defaultExpanded: true,
      destinations: [
        { id: "home", label: "Start", href: "/", icon: House, match: "exact" },
        { id: "settings", label: "Settings", href: "/settings", icon: Settings },
      ],
    },
  ],
};

createRoot(document.getElementById("root")!).render(
  <AppShell
    storagePrefix={PREFIX}
    initialPreferences={readSidebarPreferences(document.cookie, PREFIX)}
    brand={{ label: "Shop", href: "/" }}
    profile={profile}
    activePath={window.location.pathname}
  >
    <PageHeaderActions>
      <Button size="sm">New order</Button>
    </PageHeaderActions>
    <p>The page</p>
  </AppShell>,
);
```

## Example: an app with a router

In Next.js, the server reads the cookies, so the first HTML already has the stored layout. The profile holds icons and functions, so it belongs in a client component.

```tsx
// app/app-frame.tsx
"use client";

import { AppShell, type AppPanelProfile, type SidebarPreferences } from "@emk/app-nav";
import { House } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const profile: AppPanelProfile = {
  id: "shop",
  label: "Shop",
  sections: [
    {
      id: "work",
      label: "Work",
      defaultExpanded: true,
      destinations: [{ id: "home", label: "Start", href: "/", icon: House, match: "exact" }],
    },
  ],
};

export interface AppFrameProps {
  preferences: SidebarPreferences;
  children: React.ReactNode;
}

export function AppFrame({ preferences, children }: AppFrameProps): React.JSX.Element {
  return (
    <AppShell storagePrefix="shop" initialPreferences={preferences} Link={Link} profile={profile} activePath={usePathname()}>
      {children}
    </AppShell>
  );
}
```

```tsx
// app/layout.tsx
import { readSidebarPreferences } from "@emk/app-nav";
import { headers } from "next/headers";
import { AppFrame } from "./app-frame";
import "./styles.css";

export default async function RootLayout({ children }: { children: React.ReactNode }): Promise<React.JSX.Element> {
  const cookies = (await headers()).get("cookie") ?? "";
  return (
    <html lang="en">
      <body>
        <AppFrame preferences={readSidebarPreferences(cookies, "shop")}>{children}</AppFrame>
      </body>
    </html>
  );
}
```

`headers()` in the root layout makes Next.js render every page for each request. To keep static pages, read the cookies in the layout of the pages that need the panel, or pass `DEFAULT_SIDEBAR_PREFERENCES`, which ignores the stored layout.

With another router, `Link` is a component that takes `href`, a `ref` and the attributes of an anchor.

## What the app gives

| Prop of `AppShell` | Meaning |
|---|---|
| `storagePrefix` | Goes before the name of every cookie. One value per app, because cookies ignore the port. Use the same value for `readSidebarPreferences` |
| `initialPreferences` | The stored layout, or `DEFAULT_SIDEBAR_PREFERENCES` |
| `profile` | The sections and destinations. The app leaves out what a person may not see. Icons only shows the icons of the destinations, so give each one an icon. `expandLabel` and `collapseLabel` of a section hold its "Expand" and "Collapse" texts |
| `activePath` | The current path. The panel marks the most specific destination |
| `Link` | The link of the router |
| `texts` | Translations of the panel's own texts. English for each one that is missing. The texts of a section and of a list come with the `profile` |
| `brand` | The name of the app at the top. Hidden when the profile has a `selector`. Always a plain link |
| `sidebarFooter` | For example the account menu |
| `sectionState` | Reads and writes which sections are open. Without it, a reload opens the `defaultExpanded` ones. `readExpanded` runs during the first render, also on the server, so both must give the same answer |

## What a page looks like

- The frame renders `<main>` and an `<h1>` with the label of the active destination, so a page renders neither.
- The frame is as high as the window, and the page scrolls inside it. That area is a flex column, so an element that can be taller than the window needs `shrink-0`.
- `PageHeaderActions` puts its content into the header. It appears after hydration, so it is not in the first HTML.
- On a narrow screen, the sheet closes on a destination and when `activePath` changes. This does not change the stored layout.

## Licence

MIT
