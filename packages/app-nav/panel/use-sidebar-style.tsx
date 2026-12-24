"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useIsMobile } from "../hooks/use-mobile";
import { SidebarProvider } from "../ui/sidebar";
import { isMenuOpen } from "./open-menu";
import {
  isDockedOpen,
  nextAfterBorder,
  nextAfterIconClick,
  nextAfterShortcut,
  type PanelControlState,
} from "./panel-edge-toggle";
import { writeSidebarEdgeReveal, writeSidebarFloat, writeSidebarHideOnItem, writeSidebarPreferences } from "./sidebar-cookies";
import { useFocusAfterHide, type FocusAfterHide } from "./use-focus-after-hide";
import { hidesPanelOnDestination, type SidebarLayout, type SidebarPreferences } from "./sidebar-preferences";

interface SidebarStyleContextValue extends PanelControlState, Pick<FocusAfterHide, "panelRef" | "headerToggleRef" | "focusHeaderToggle"> {
  /** The panel covers the page. A destination click, a page click, and Escape hide it. */
  floatOverPage: boolean;
  setFloatOverPage: (floatOverPage: boolean) => void;
  /** A destination click hides the panel. Forced on while floating. */
  hideOnItemSelect: boolean;
  setHideOnItemSelect: (hideOnItemSelect: boolean) => void;
  /** A hidden panel shows a clickable opener on the left edge. */
  edgeReveal: boolean;
  setEdgeReveal: (edgeReveal: boolean) => void;
  setLayout: (layout: SidebarLayout) => void;
  /** Panel icon. Shows, hides, or widens the panel without changing its layout. */
  toggleIcon: () => void;
  /** Shows a hidden panel in its current layout. */
  showPanel: () => void;
  applyBorder: () => void;
  /** A list item click. Hides when that option or float is on, otherwise returns a full Icons-only panel to the rail. */
  onDestinationClick: () => void;
  hide: () => void;
}

const SidebarStyleContext = createContext<SidebarStyleContextValue | null>(null);

/** Hides a floating panel on Escape. The Escape that closes a menu does not hide it. */
function useEscapeToHide(floating: boolean, hide: () => void): void {
  useEffect(() => {
    if (!floating) {
      return;
    }
    // Looked up before the menu sees the key and closes.
    let menuWasOpen = false;
    const lookUpMenu = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        menuWasOpen = isMenuOpen();
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && !menuWasOpen) {
        hide();
      }
    };
    window.addEventListener("keydown", lookUpMenu, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", lookUpMenu, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [floating, hide]);
}

/** The state of the panel. Layout and visibility are stored apart from each other. */
export function SidebarStyleProvider({
  storagePrefix,
  initialPreferences,
  children,
}: {
  storagePrefix: string;
  initialPreferences: SidebarPreferences;
  children: ReactNode;
}): React.JSX.Element {
  const [state, setState] = useState<PanelControlState>({
    layout: initialPreferences.layout,
    visible: initialPreferences.visible,
    iconExpanded: false,
  });
  const [edgeReveal, setEdgeRevealState] = useState(initialPreferences.edgeReveal);
  const [floatOverPage, setFloatState] = useState(initialPreferences.floatOverPage);
  const [hideOnItemSelect, setHideState] = useState(initialPreferences.hideOnItemSelect);
  const { layout, visible, iconExpanded } = state;
  const isMobile = useIsMobile();
  const { panelRef, headerToggleRef, focusHeaderToggle, noteFocus } = useFocusAfterHide(visible);

  const commit = useCallback((next: PanelControlState) => {
    if (!next.visible) noteFocus();
    setState(next);
    writeSidebarPreferences(storagePrefix, next.layout, next.visible);
  }, [noteFocus, storagePrefix]);

  const setLayout = useCallback((next: SidebarLayout) => {
    commit({ layout: next, visible: true, iconExpanded: false });
  }, [commit]);

  const toggleIcon = useCallback(() => {
    commit(nextAfterIconClick(state));
  }, [commit, state]);

  const showPanel = useCallback(() => {
    if (!visible) {
      commit({ layout, visible: true, iconExpanded: false });
    }
  }, [commit, layout, visible]);

  const setEdgeReveal = useCallback((next: boolean) => {
    setEdgeRevealState(next);
    writeSidebarEdgeReveal(storagePrefix, next);
  }, [storagePrefix]);

  const setFloatOverPage = useCallback((next: boolean) => {
    setFloatState(next);
    writeSidebarFloat(storagePrefix, next);
  }, [storagePrefix]);

  const setHideOnItemSelect = useCallback((next: boolean) => {
    if (floatOverPage) {
      return;
    }
    setHideState(next);
    writeSidebarHideOnItem(storagePrefix, next);
  }, [floatOverPage, storagePrefix]);

  const applyBorder = useCallback(() => {
    const next = nextAfterBorder(state);
    if (next.layout === layout && next.visible === visible) {
      // The temporary width of Icons only is not stored.
      setState(next);
      return;
    }
    commit(next);
  }, [commit, layout, state, visible]);

  const hide = useCallback(() => {
    // A narrow screen shows the sheet, so nothing there hides the stored panel.
    if (visible && !isMobile) {
      commit({ layout, visible: false, iconExpanded: false });
    }
  }, [commit, isMobile, layout, visible]);

  const onDestinationClick = useCallback(() => {
    if (hidesPanelOnDestination(floatOverPage, hideOnItemSelect)) {
      hide();
    } else if (iconExpanded) {
      setState({ layout, visible, iconExpanded: false });
    }
  }, [floatOverPage, hide, hideOnItemSelect, iconExpanded, layout, visible]);

  const onShortcut = useCallback(() => {
    commit(nextAfterShortcut(state));
  }, [commit, state]);

  useEscapeToHide(visible && floatOverPage, hide);

  const value = useMemo<SidebarStyleContextValue>(
    () => ({
      panelRef,
      headerToggleRef,
      focusHeaderToggle,
      layout,
      visible,
      iconExpanded,
      floatOverPage,
      setFloatOverPage,
      hideOnItemSelect,
      setHideOnItemSelect,
      edgeReveal,
      setEdgeReveal,
      setLayout,
      toggleIcon,
      showPanel,
      applyBorder,
      onDestinationClick,
      hide,
    }),
    [panelRef, headerToggleRef, focusHeaderToggle, layout, visible, iconExpanded, floatOverPage, setFloatOverPage, hideOnItemSelect, setHideOnItemSelect, edgeReveal, setEdgeReveal, setLayout, toggleIcon, showPanel, applyBorder, onDestinationClick, hide],
  );

  return (
    <SidebarStyleContext.Provider value={value}>
      <SidebarProvider open={isDockedOpen(state, floatOverPage)} onToggle={onShortcut}>
        {children}
      </SidebarProvider>
    </SidebarStyleContext.Provider>
  );
}

export function useSidebarStyle(): SidebarStyleContextValue {
  const context = useContext(SidebarStyleContext);
  if (!context) {
    throw new Error("useSidebarStyle must be used within a SidebarStyleProvider.");
  }
  return context;
}
