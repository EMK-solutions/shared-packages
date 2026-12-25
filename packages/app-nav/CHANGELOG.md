# Changelog

## 0.1.1

Everything new is optional. An app that uses none of it keeps its behavior, its cookies and its look, with one exception: an active destination with an empty label now shows the label of the profile as the title of the page. Before, the title was empty. Needs `@emk/ui-kit` 0.1.1 or a later 0.1 version, as before.

- `writePreferences` of `AppShell` stores the layout in place of the cookies, for example for an app that is loaded from a file
- `content` of a destination shows the app's own content below it, such as a tree, with a toggle in the row. `readContentExpanded` and `writeContentExpanded` of `sectionState` store whether it is open
- `useAppPanelItemSelect` lets an item in that content change the panel as a click on a destination does
- `panelWidth`, `fullWidthPage` and `pageTitle` of `AppShell` set the width of the panel, the width of the page and the title in the header
- `inApp` of `brand` opens the name of the app with the link of the app

## 0.1.0

First release. Needs `@emk/ui-kit` 0.1.1 or a later 0.1 version
