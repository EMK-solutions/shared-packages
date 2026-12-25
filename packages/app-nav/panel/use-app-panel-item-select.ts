"use client";

import { useSidebar } from "../ui/sidebar";
import { useSidebarStyle } from "./use-sidebar-style";

/**
 * Does to the panel what a click on a destination does. Content below a destination calls it when the person
 * chooses an item there, because no click in the content changes the panel by itself. Only below `AppShell`.
 */
export function useAppPanelItemSelect(): () => void {
  const { isMobile, setOpenMobile } = useSidebar();
  const { onDestinationClick } = useSidebarStyle();
  return () => {
    // The sheet of a narrow screen is not the stored panel, so only a wide screen changes that one.
    if (isMobile) setOpenMobile(false);
    else onDestinationClick();
  };
}
