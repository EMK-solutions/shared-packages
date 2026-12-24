"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";

/** Marks the controls outside the panel that show it. They go away when it shows. */
export const PANEL_OPENER = { "data-panel-opener": "" };

export interface PanelFocus {
  /** The docked panel. */
  panelRef: RefObject<HTMLDivElement | null>;
  /** The toggle at the top of the panel. */
  panelToggleRef: RefObject<HTMLButtonElement | null>;
  /** The toggle in the page header, which shows a hidden panel again. */
  headerToggleRef: RefObject<HTMLButtonElement | null>;
  focusHeaderToggle: () => void;
  /** Call it before the panel shows or hides. Afterwards the focused element can be gone. */
  noteFocus: (willBeVisible: boolean) => void;
}

/** Whether a move of the focus takes it from nobody. A page that has just opened can have focused a field of its own. */
function isFocusFree(panel: HTMLElement | null): boolean {
  const active = document.activeElement;
  return !active || active === document.body || (panel?.contains(active) ?? false);
}

/** Keeps the focus when the control that has it goes away: from the panel to the header toggle, and back. */
export function usePanelFocus(visible: boolean): PanelFocus {
  const panelRef = useRef<HTMLDivElement>(null);
  const panelToggleRef = useRef<HTMLButtonElement>(null);
  const headerToggleRef = useRef<HTMLButtonElement>(null);
  const losesFocus = useRef(false);

  const focusHeaderToggle = useCallback(() => {
    if (isFocusFree(panelRef.current)) headerToggleRef.current?.focus();
  }, []);
  const noteFocus = useCallback((willBeVisible: boolean) => {
    const active = document.activeElement;
    losesFocus.current = willBeVisible
      // The display menu of the header toggle also shows the panel.
      ? active?.closest("[data-panel-opener], [role='menu']") != null
      : panelRef.current?.contains(active) ?? false;
  }, []);

  useEffect(() => {
    if (losesFocus.current) {
      if (!visible) focusHeaderToggle();
      else if (isFocusFree(null)) panelToggleRef.current?.focus({ preventScroll: true });
    }
    losesFocus.current = false;
  }, [focusHeaderToggle, visible]);

  return { panelRef, panelToggleRef, headerToggleRef, focusHeaderToggle, noteFocus };
}
