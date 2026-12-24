/** How the app panel is laid out when it is shown. */
export type SidebarLayout = "expanded" | "icon";

export interface SidebarPreferences {
  layout: SidebarLayout;
  visible: boolean;
  /** A hidden panel shows a clickable opener on the left edge. */
  edgeReveal: boolean;
  /** The panel covers the page. Implies hide-on-item. */
  floatOverPage: boolean;
  /** A destination click hides the panel. */
  hideOnItemSelect: boolean;
}

export const DEFAULT_SIDEBAR_PREFERENCES: SidebarPreferences = {
  layout: "expanded",
  visible: true,
  edgeReveal: false,
  floatOverPage: false,
  hideOnItemSelect: false,
};

export function parseSidebarLayout(value: string | undefined | null): SidebarLayout | undefined {
  if (value === "expanded" || value === "icon") {
    return value;
  }
  return undefined;
}

/** A destination click hides the panel. Floating always hides on that click. */
export function hidesPanelOnDestination(floatOverPage: boolean, hideOnItemSelect: boolean): boolean {
  return floatOverPage || hideOnItemSelect;
}

/** A page click hides a floating panel. An open menu is not that click. */
export function shouldHideFloatingPanelOnPagePointer(
  floatOverPage: boolean,
  visible: boolean,
  menuOpen: boolean,
): boolean {
  return floatOverPage && visible && !menuOpen;
}
