# Changelog

## 0.1.2

The addition is optional. Needs `@emk/ui-kit` 0.1.1 or a later 0.1 version, as before.

- `PageHeaderTitle` puts the title of a page into the header in place of the default one, for example a path with links
- The actions in the header keep their width, and a long title is cut off instead. `PageHeaderActions` outside of `AppShell` puts a gap between its items

## 0.1.1

The additions are optional. An app that uses none of them keeps its behavior, its cookies and its look, apart from the fix below. Needs `@emk/ui-kit` 0.1.1 or a later 0.1 version, as before.

- `writePreferences` of `AppShell` stores the layout in place of the cookies, for example for an app that is loaded from a file
- `content` of a destination shows the app's own content below it, such as a tree, with a toggle in the row. `readContentExpanded` and `writeContentExpanded` of `sectionState` store whether it is open
- `useAppPanelItemSelect` lets an item in that content change the panel as a click on a destination does
- `panelWidth`, `fullWidthPage` and `pageTitle` of `AppShell` set the width of the panel, the width of the page and the title in the header
- `inApp` of `brand` opens the name of the app with the link of the app

One fix, for every app:

- The clickable border of the panel is only outside of the panel now. Before, it also covered the outer 8 pixels inside, so a click on the scrollbar of the panel could change the panel. The line on hover is on the edge of a floating panel too, not beside it

## 0.1.0

First release. Needs `@emk/ui-kit` 0.1.1 or a later 0.1 version
