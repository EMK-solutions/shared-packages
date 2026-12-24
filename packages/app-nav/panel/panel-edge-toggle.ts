import type { SidebarLayout } from "./sidebar-preferences";

export interface PanelControlState {
  layout: SidebarLayout;
  visible: boolean;
  /** Icons only, drawn as the full docked panel. The layout stays Icons only. */
  iconExpanded: boolean;
}

/** Whether the full panel takes its own width beside the page. A floating panel, the rail and a hidden panel do not. */
export function isDockedOpen(state: PanelControlState, floatOverPage: boolean): boolean {
  return state.visible && !floatOverPage && (state.layout === "expanded" || state.iconExpanded);
}

/** Right border. Hidden panels have no border. */
export function nextAfterBorder(state: PanelControlState): PanelControlState {
  if (!state.visible) {
    return state;
  }
  if (state.layout === "icon") {
    return { ...state, iconExpanded: !state.iconExpanded };
  }
  return { layout: state.layout, visible: false, iconExpanded: false };
}

/**
 * Panel icon. The layout stays as it is.
 * Expanded shows or hides the panel. Icons only switches the rail and the full panel.
 * A hidden panel is shown in its current layout.
 */
export function nextAfterIconClick(state: PanelControlState): PanelControlState {
  if (!state.visible) {
    return { ...state, visible: true, iconExpanded: false };
  }
  if (state.layout === "icon") {
    return { ...state, iconExpanded: !state.iconExpanded };
  }
  return { layout: state.layout, visible: false, iconExpanded: false };
}

/** Keyboard shortcut follows the border, and shows a hidden panel in its current layout. */
export function nextAfterShortcut(state: PanelControlState): PanelControlState {
  if (!state.visible) {
    return { ...state, visible: true, iconExpanded: false };
  }
  return nextAfterBorder(state);
}
