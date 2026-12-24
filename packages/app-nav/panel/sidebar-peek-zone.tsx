"use client";

import { ChevronRight } from "lucide-react";
import { useSidebar } from "../ui/sidebar";
import { usePanelHost } from "./panel-host";
import { PANEL_OPENER } from "./use-panel-focus";
import { useSidebarStyle } from "./use-sidebar-style";

/** Classes for a panel that overlays the page. The page does not move. */
export const SIDEBAR_PEEK_CLASS = "data-[peek=true]:left-0! data-[peek=true]:z-30 data-[peek=true]:shadow-xl";

/**
 * Narrow opener on the left edge. A click shows the panel.
 * Pointer proximity does not open it. It is invisible until hover or focus, except on a touch screen, which has no hover.
 */
export function SidebarEdgeOpener(): React.JSX.Element | null {
  const { texts } = usePanelHost();
  const { isMobile } = useSidebar();
  const { visible, edgeReveal, showPanel } = useSidebarStyle();

  if (isMobile || visible || !edgeReveal) {
    return null;
  }
  return (
    <button
      type="button"
      {...PANEL_OPENER}
      data-testid="sidebar-edge-opener"
      aria-label={texts.open}
      title={texts.open}
      className="fixed inset-y-0 left-0 z-20 hidden w-4 cursor-pointer items-center justify-center border-r border-border bg-sidebar text-muted-foreground [@media(hover:hover)]:border-transparent [@media(hover:hover)]:bg-transparent [@media(hover:hover)]:text-transparent hover:border-border hover:bg-sidebar hover:text-muted-foreground focus-visible:border-border focus-visible:bg-sidebar focus-visible:text-foreground md:flex"
      onClick={showPanel}
    >
      <ChevronRight aria-hidden="true" className="size-4" />
    </button>
  );
}
