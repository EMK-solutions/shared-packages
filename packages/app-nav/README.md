# @emk/app-nav

The left navigation panel of an app and the frame around its pages. It works with any React 19 framework and any router, and needs no sign-in and no translation package.

- Sections that fold, destinations with icons, and lists below a destination with search and "Browse all"
- The app's own content below a destination, such as a tree
- An optional selector for the products of an app
- Two layouts, expanded and icons only, and options to float over the page, to close on a click, and to open from the left edge. A person picks them in the panel. Cookies keep them, or the app stores them itself
- A sheet on a narrow screen, and `Ctrl+B` or `Cmd+B`
- A header with the title of the page and a place for its actions

## Install

```bash
pnpm add \
  https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.1/emk-ui-kit-0.1.1.tgz \
  https://github.com/EMK-solutions/shared-packages/releases/download/app-nav-v0.1.2/emk-app-nav-0.1.2.tgz \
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
| `@emk/app-nav` | `AppShell`, `PageHeaderActions`, `PageHeaderTitle`, `useAppPanelItemSelect`, `readSidebarPreferences`, `DEFAULT_SIDEBAR_PREFERENCES` and the types. Also `NavSection`, `NavItem` and `ProfileSelector` |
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

## Example: an app that stores the layout itself

In an app that is loaded from a file, the browser drops cookies without an error. Such an app reads the layout from its own storage before the first render, and stores it in `writePreferences`. The panel then writes no cookie.

```tsx
import { AppShell, DEFAULT_SIDEBAR_PREFERENCES, type AppPanelProfile, type SidebarPreferences } from "@emk/app-nav";

const STORAGE_KEY = "shop-panel";

function readPreferences(): SidebarPreferences {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<SidebarPreferences>;
    return { ...DEFAULT_SIDEBAR_PREFERENCES, ...stored };
  } catch {
    return DEFAULT_SIDEBAR_PREFERENCES;
  }
}

function writePreferences(preferences: SidebarPreferences): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}

const initialPreferences = readPreferences();

export interface AppFrameProps {
  profile: AppPanelProfile;
  activePath: string;
  children: React.ReactNode;
}

export function AppFrame({ profile, activePath, children }: AppFrameProps): React.JSX.Element {
  return (
    <AppShell
      storagePrefix="shop"
      initialPreferences={initialPreferences}
      writePreferences={writePreferences}
      profile={profile}
      activePath={activePath}
    >
      {children}
    </AppShell>
  );
}
```

`writePreferences` always gets all values, also those that did not change. It is not called on the first render.

## What the app gives

| Prop of `AppShell` | Meaning |
|---|---|
| `storagePrefix` | Goes before the name of every cookie. One value per app, because cookies ignore the port. Use the same value for `readSidebarPreferences`. Required also with `writePreferences`, which does not use it |
| `initialPreferences` | The stored layout, or `DEFAULT_SIDEBAR_PREFERENCES` |
| `writePreferences` | Stores the layout in place of the cookies. Gets all values after each change. Without it, the panel writes cookies |
| `panelWidth` | The width of the full panel as a CSS length, such as `"20rem"`. `16rem` without it. Icons only and the sheet of a narrow screen keep their width |
| `fullWidthPage` | The page takes the whole width beside the panel. Without it, the page is at most `120rem` wide and centered |
| `pageTitle` | The title in the header. Without it, or when it is empty, the label of the active destination |
| `profile` | The sections and destinations. The app leaves out what a person may not see. Icons only shows the icons of the destinations, so give each one an icon. `expandLabel` and `collapseLabel` of a section hold its "Expand" and "Collapse" texts |
| `activePath` | The current path. The panel marks the most specific destination |
| `Link` | The link of the router |
| `texts` | Translations of the panel's own texts. English for each one that is missing. The texts of a section and of a list come with the `profile` |
| `brand` | The name of the app at the top. Hidden when the profile has a `selector`. A plain link. With `inApp: true`, the `Link` of the app, for an address that is a page of this app |
| `sidebarFooter` | For example the account menu |
| `sectionState` | Reads and writes which sections are open, and with the optional `readContentExpanded` and `writeContentExpanded` also which content below a destination is. Without it, a reload opens the `defaultExpanded` ones. `readExpanded` and `readContentExpanded` run during the first render, also on the server, so both must give the same answer |

## Content below a destination

A destination can show the app's own content below it, such as a tree. The panel adds a toggle to the row.

```tsx
import { useAppPanelItemSelect, type AppPanelDestination } from "@emk/app-nav";
import { Library } from "lucide-react";

function ShelfList({ openShelf }: { openShelf: (name: string) => void }): React.JSX.Element {
  const onItemSelect = useAppPanelItemSelect();
  return (
    <ul>
      {["Novels", "Travel"].map((name) => (
        <li key={name}>
          <button
            type="button"
            className="cursor-pointer px-8 py-1 text-sm"
            onClick={() => {
              openShelf(name);
              onItemSelect();
            }}
          >
            {name}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function libraryDestination(openShelf: (name: string) => void): AppPanelDestination {
  return {
    id: "library",
    label: "Library",
    href: "/library",
    icon: Library,
    content: { body: <ShelfList openShelf={openShelf} />, defaultExpanded: true },
  };
}
```

`expandLabel` and `collapseLabel` of `content` translate the name of the toggle.

- **When it unfolds.** At first as `readContentExpanded` says, else `defaultExpanded`, else it is folded. It is also unfolded while its destination is active, and a click on the destination unfolds it again. Only the toggle stores a choice, and folding wins over an active destination.
- **Folded content is not rendered**, so its own React state is lost. Keep outside of it what must stay. The same happens when the person folds the whole section. On a wide screen, unfolded content stays rendered in icons only and in a hidden panel. On a narrow screen, closing the sheet removes the content, so it starts again from the stored choice.
- **A click in the content never changes the panel.** For the click that chooses an item, call the function from `useAppPanelItemSelect()`. It does what a click on a destination does: it closes the sheet of a narrow screen, hides a panel that floats or closes on a click, and returns a widened panel to icons only. The hook works only in a component inside `body`.
- **The panel scrolls in both directions.** Wide content scrolls the panel sideways. Content that needs its own scroll area brings one.
- **Icons only hides the content.** Selecting the destination there widens the panel, without storing that. A panel that closes on a click hides instead, as for every destination.
- **Escape in a field of the content** calls `preventDefault()` when the field uses the key. Without that, a floating panel hides.
- **An open menu** has `role="menu"` and `data-state="open"`, as the menus of Radix do. Without them, the click or the key that closes the menu also hides a floating panel.
- **The panel itself is a Tailwind `group`.** Give the groups in the content a name, such as `group/row`, or `group-hover:` reacts to the whole panel.

A disabled destination and a row of a child list show no content. With both `children` and `content`, the list is above the content, and the toggle folds only the content.

## What a page looks like

- The frame renders `<main>` and an `<h1>` with `pageTitle` or the label of the active destination, so a page renders neither. The one exception is a page with `PageHeaderTitle`.
- `PageHeaderTitle` puts the page's own title into the header in place of that `<h1>`, for example a path with links. The page brings its own `<h1>` in it. It wins over `pageTitle`, and the default title returns when it goes away.
- The frame is as high as the window, and the page scrolls inside it. That area is a flex column, so an element that can be taller than the window needs `shrink-0`.
- `PageHeaderActions` puts its content into the header. It and `PageHeaderTitle` appear after hydration, so they are not in the first HTML.
- On a narrow screen, the sheet closes on a destination and when `activePath` changes. This does not change the stored layout.

## Licence

MIT
