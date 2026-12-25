"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useIsMobile } from "../hooks/use-mobile";
import { SidebarProvider } from "../ui/sidebar";
import { isMenuOpen, isTooltipOpen } from "./open-menu";
import {
  isDockedOpen,
  nextAfterBorder,
  nextAfterIconClick,
  nextAfterShortcut,
  type PanelControlState,
} from "./panel-edge-toggle";
import { usePanelFocus, type PanelFocus } from "./use-panel-focus";
import { usePreferenceStore } from "./use-preference-store";
import { hidesPanelOnDestination, type SidebarLayout, type SidebarPreferences } from "./sidebar-preferences";

interface SidebarStyleContextValue extends PanelControlState, Omit<PanelFocus, "noteFocus"> {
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
  /** A click on a destination with content. Hides like any destination, otherwise widens the rail for now, to show the content. */
  onContentDestinationClick: () => void;
  hide: () => void;
}

const SidebarStyleContext = createContext<SidebarStyleContextValue | null>(null);

/** Hides a floating panel on Escape. An Escape that closes something else, such as a menu or the section search, does not hide it. */
function useEscapeToHide(floating: boolean, hide: () => void): void {
  useEffect(() => {
    if (!floating) {
      return;
    }
    // Looked up before the menu or the tooltip sees the key and closes.
    let menuWasOpen = false;
    let tooltipWasOpen = false;
    const lookUpOpen = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        menuWasOpen = isMenuOpen();
        tooltipWasOpen = isTooltipOpen();
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      const isTaken = menuWasOpen || (event.defaultPrevented && !tooltipWasOpen);
      if (event.key === "Escape" && !isTaken) {
        hide();
      }
    };
    window.addEventListener("keydown", lookUpOpen, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", lookUpOpen, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [floating, hide]);
}

/** The state of the panel. Layout and visibility are stored apart from each other. */
export function SidebarStyleProvider({
  storagePrefix,
  initialPreferences,
  writePreferences,
  panelWidth,
  children,
}: {
  storagePrefix: string;
  initialPreferences: SidebarPreferences;
  /** Stores the layout in place of the cookies. */
  writePreferences?: (preferences: SidebarPreferences) => void;
  /** Width of the full panel as a CSS length. The default of `SidebarProvider` when omitted. */
  panelWidth?: string;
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
  const { panelRef, panelToggleRef, headerToggleRef, focusHeaderToggle, noteFocus } = usePanelFocus(visible);
  const store = usePreferenceStore({ storagePrefix, initialPreferences, writePreferences });

  const commit = useCallback((next: PanelControlState) => {
    noteFocus(next.visible);
    setState(next);
    store({ layout: next.layout, visible: next.visible });
  }, [noteFocus, store]);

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
    store({ edgeReveal: next });
  }, [store]);

  const setFloatOverPage = useCallback((next: boolean) => {
    setFloatState(next);
    store({ floatOverPage: next });
  }, [store]);

  const setHideOnItemSelect = useCallback((next: boolean) => {
    if (floatOverPage) {
      return;
    }
    setHideState(next);
    store({ hideOnItemSelect: next });
  }, [floatOverPage, store]);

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

  const onContentDestinationClick = useCallback(() => {
    if (hidesPanelOnDestination(floatOverPage, hideOnItemSelect)) {
      hide();
    } else if (layout === "icon" && !iconExpanded) {
      // The temporary width of Icons only is not stored.
      setState({ layout, visible, iconExpanded: true });
    }
  }, [floatOverPage, hide, hideOnItemSelect, iconExpanded, layout, visible]);

  const onShortcut = useCallback(() => {
    commit(nextAfterShortcut(state));
  }, [commit, state]);

  useEscapeToHide(visible && floatOverPage, hide);

  const value = useMemo<SidebarStyleContextValue>(
    () => ({
      panelRef,
      panelToggleRef,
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
      onContentDestinationClick,
      hide,
    }),
    [panelRef, panelToggleRef, headerToggleRef, focusHeaderToggle, layout, visible, iconExpanded, floatOverPage, setFloatOverPage, hideOnItemSelect, setHideOnItemSelect, edgeReveal, setEdgeReveal, setLayout, toggleIcon, showPanel, applyBorder, onDestinationClick, onContentDestinationClick, hide],
  );

  // No key without a width: a key with `undefined` would remove the default.
  const widthStyle = panelWidth ? ({ "--sidebar-width": panelWidth } as CSSProperties) : undefined;

  return (
    <SidebarStyleContext.Provider value={value}>
      <SidebarProvider open={isDockedOpen(state, floatOverPage)} onToggle={onShortcut} style={widthStyle}>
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
