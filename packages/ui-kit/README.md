# @emk/ui-kit

Base React controls and a theme for Tailwind CSS 4. It works with any React 19 framework, also in server components.

## Install

```bash
pnpm add https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.0/emk-ui-kit-0.1.0.tgz react
```

Import the theme after Tailwind, in the stylesheet of the app:

```css
@import "tailwindcss";
@import "@emk/ui-kit/theme.css";
```

## Entry points

| Import | Holds |
|---|---|
| `@emk/ui-kit/ui/button` | `Button`, `buttonVariants` |
| `@emk/ui-kit/ui/input` | `Input` |
| `@emk/ui-kit/lib/utils` | `cn`: joins class names, and the last of two that clash wins |
| `@emk/ui-kit/theme.css` | The color and radius tokens, their light and dark values, and the dark variant |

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
