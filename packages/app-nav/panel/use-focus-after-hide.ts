"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";

export interface FocusAfterHide {
  /** The docked panel. */
  panelRef: RefObject<HTMLDivElement | null>;
  /** The toggle in the page header, which shows a hidden panel again. */
  headerToggleRef: RefObject<HTMLButtonElement | null>;
  focusHeaderToggle: () => void;
  /** Call it before the panel hides. Afterwards the focused element can be gone. */
  noteFocus: () => void;
}

/** Moves the focus to the header toggle when the panel hides with the focus inside it. */
export function useFocusAfterHide(visible: boolean): FocusAfterHide {
  const panelRef = useRef<HTMLDivElement>(null);
  const headerToggleRef = useRef<HTMLButtonElement>(null);
  const focusWasInside = useRef(false);

  const focusHeaderToggle = useCallback(() => headerToggleRef.current?.focus(), []);
  const noteFocus = useCallback(() => {
    focusWasInside.current = panelRef.current?.contains(document.activeElement) ?? false;
  }, []);

  useEffect(() => {
    if (!visible && focusWasInside.current) focusHeaderToggle();
    focusWasInside.current = false;
  }, [focusHeaderToggle, visible]);

  return { panelRef, headerToggleRef, focusHeaderToggle, noteFocus };
}
