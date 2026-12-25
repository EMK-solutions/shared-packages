import {
  DEFAULT_SIDEBAR_PREFERENCES,
  parseSidebarLayout,
  type SidebarLayout,
  type SidebarPreferences,
} from "./sidebar-preferences";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

type SidebarCookie =
  | "sidebar_layout"
  | "sidebar_visible"
  | "sidebar_edge_reveal"
  | "sidebar_float"
  | "sidebar_hide_on_item";

const COOKIE_NAMES: Record<keyof SidebarPreferences, SidebarCookie> = {
  layout: "sidebar_layout",
  visible: "sidebar_visible",
  edgeReveal: "sidebar_edge_reveal",
  floatOverPage: "sidebar_float",
  hideOnItemSelect: "sidebar_hide_on_item",
};

/** One cookie from a `document.cookie`-style string. */
export function readCookie(cookieHeader: string, name: string): string | undefined {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

/**
 * Sidebar preferences from a `document.cookie`-style string. The prefix keeps apps on one host apart,
 * because cookies ignore the port. A cookie that is not there takes its value from `earlier`,
 * for an app that stored the layout under other names before.
 */
export function readSidebarPreferences(
  cookieHeader: string,
  prefix: string,
  earlier: SidebarPreferences = DEFAULT_SIDEBAR_PREFERENCES,
): SidebarPreferences {
  const flag = (name: SidebarCookie, fallback: boolean): boolean => {
    const value = readCookie(cookieHeader, `${prefix}_${name}`);
    return value === undefined ? fallback : value === "true";
  };
  const visible = readCookie(cookieHeader, `${prefix}_sidebar_visible`);
  return {
    layout: parseSidebarLayout(readCookie(cookieHeader, `${prefix}_sidebar_layout`)) ?? earlier.layout,
    visible: visible === undefined ? earlier.visible : visible !== "false",
    edgeReveal: flag("sidebar_edge_reveal", earlier.edgeReveal),
    floatOverPage: flag("sidebar_float", earlier.floatOverPage),
    hideOnItemSelect: flag("sidebar_hide_on_item", earlier.hideOnItemSelect),
  };
}

function writeCookie(prefix: string, name: SidebarCookie, value: string | boolean): void {
  document.cookie = `${prefix}_${name}=${value}; path=/; max-age=${COOKIE_MAX_AGE}`;
}

/** Persists only the values in `change`. */
export function writeSidebarChange(prefix: string, change: Partial<SidebarPreferences>): void {
  for (const key of Object.keys(COOKIE_NAMES) as (keyof SidebarPreferences)[]) {
    const value = change[key];
    if (value !== undefined) {
      writeCookie(prefix, COOKIE_NAMES[key], value);
    }
  }
}

/** Persists the layout and whether the panel is shown. Does not touch edge reveal. */
export function writeSidebarPreferences(prefix: string, layout: SidebarLayout, visible: boolean): void {
  writeSidebarChange(prefix, { layout, visible });
}

/** Persists whether a hidden panel shows the left-edge opener. */
export function writeSidebarEdgeReveal(prefix: string, edgeReveal: boolean): void {
  writeSidebarChange(prefix, { edgeReveal });
}

/** Persists whether the panel covers the page. */
export function writeSidebarFloat(prefix: string, floatOverPage: boolean): void {
  writeSidebarChange(prefix, { floatOverPage });
}

/** Persists whether a destination click hides the panel. */
export function writeSidebarHideOnItem(prefix: string, hideOnItemSelect: boolean): void {
  writeSidebarChange(prefix, { hideOnItemSelect });
}
