# @emk/ui-kit

Base React controls and a theme for Tailwind CSS 4. It works with any React 19 framework, also in server components. The menu, the sheet, the separator and the tooltip are client components.

## Install

```bash
pnpm add https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.1/emk-ui-kit-0.1.1.tgz react react-dom
```

Import the theme after Tailwind, in the stylesheet of the app:

```css
@import "tailwindcss";
@import "@emk/ui-kit/theme.css";
@import "@emk/ui-kit/motion.css";
```

`motion.css` animates the menu, the sheet and the tooltip. An app without them leaves it out.

## Entry points

| Import | Holds |
|---|---|
| `@emk/ui-kit/ui/button` | `Button`, `buttonVariants` |
| `@emk/ui-kit/ui/input` | `Input` |
| `@emk/ui-kit/ui/dropdown-menu` | `DropdownMenu` and its parts. `useMenuFocusHandoff` for an item that opens another surface |
| `@emk/ui-kit/ui/sheet` | `Sheet` and its parts: a dialog at one side of the window |
| `@emk/ui-kit/ui/separator` | `Separator` |
| `@emk/ui-kit/ui/skeleton` | `Skeleton`, for content that is loading |
| `@emk/ui-kit/ui/tooltip` | `Tooltip` and its parts. `TooltipProvider` goes around them |
| `@emk/ui-kit/lib/utils` | `cn`: joins class names, and the last of two that clash wins |
| `@emk/ui-kit/theme.css` | The color and radius tokens, their light and dark values, and the dark variant |
| `@emk/ui-kit/motion.css` | The animations, from `tw-animate-css` |

## Example

```tsx
import { Button } from "@emk/ui-kit/ui/button";

export function Actions(): React.JSX.Element {
  return (
    <>
      <Button>Save</Button>
      <Button variant="outline" asChild>
        <a href="/about">About</a>
      </Button>
    </>
  );
}
```

## Theme

The theme sets variables only. The app styles its own page, for example the background. Dark mode is on inside an element with the class `dark`, such as `html`.

To change a color, set its variable after the import, as the three parts of an HSL color:

```css
:root {
  --primary: 221 83% 53%;
}
```

## Licence

MIT
