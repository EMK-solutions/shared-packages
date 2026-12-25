"use client";

import { useRef, type ReactNode } from "react";
import { cn } from "@emk/ui-kit/lib/utils";
import { SidebarInset } from "../ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { SidebarEdgeOpener } from "./sidebar-peek-zone";
import { isMenuOpen } from "./open-menu";
import { PageHeaderSlotProvider } from "./page-header-slot";
import { PanelHostProvider, type AppPanelLink, type AppPanelTexts } from "./panel-host";
import { shouldHideFloatingPanelOnPagePointer, type SidebarPreferences } from "./sidebar-preferences";
import { SidebarStyleProvider, useSidebarStyle } from "./use-sidebar-style";
import { WorkspaceHeader } from "./workspace-header";
import type {
  AppPanelBrand,
  AppPanelProfile,
  AppPanelSectionState,
} from "./app-panel-types";

export interface AppShellProps {
  /** Goes before the name of every cookie that stores the layout. One value per app. */
  storagePrefix: string;
  /** The stored layout, read before the first render. */
  initialPreferences: SidebarPreferences;
  /** Stores the layout in place of the cookies. Gets all values after each change. Cookies are written when omitted. */
  writePreferences?: (preferences: SidebarPreferences) => void;
  /** Width of the full panel as a CSS length, such as "20rem". 16rem when omitted. */
  panelWidth?: string;
  /** The page takes the whole width beside the panel. Without it, the page is at most 120rem wide and centered. */
  fullWidthPage?: boolean;
  /** The title in the header. The label of the active destination when omitted or empty. */
  pageTitle?: string;
  /** The link of the app's router. A plain anchor when omitted. */
  Link?: AppPanelLink;
  /** Translations of the panel's own texts. English when omitted. */
  texts?: Partial<AppPanelTexts>;
  /** The app name in the sidebar header. Shown when the profile has no selector. */
  brand?: AppPanelBrand;
  /** Identity and account menu supplied by the host. */
  sidebarFooter?: ReactNode;
  profile: AppPanelProfile;
  /** The current path, in the form of the destinations' `href`. */
  activePath: string;
  sectionState?: AppPanelSectionState;
  children: ReactNode;
}

type PanelFrameProps = Omit<
  AppShellProps,
  "storagePrefix" | "initialPreferences" | "writePreferences" | "panelWidth" | "Link" | "texts"
>;

function PanelFrame({
  fullWidthPage = false,
  pageTitle,
  brand,
  sidebarFooter,
  profile,
  activePath,
  sectionState,
  children,
}: PanelFrameProps): React.JSX.Element {
  const { visible, floatOverPage, hide } = useSidebarStyle();
  // A menu closes on the pointer down, before the click that follows it.
  const menuWasOpen = useRef(false);
  const dismissFloatingPanel = (menuOpen: boolean): void => {
    if (shouldHideFloatingPanelOnPagePointer(floatOverPage, visible, menuOpen)) {
      hide();
    }
  };

  return (
    <PageHeaderSlotProvider>
      <AppSidebar
        brand={brand}
        footer={sidebarFooter}
        profile={profile}
        activePath={activePath}
        sectionState={sectionState}
      />
      <SidebarEdgeOpener />
      <SidebarInset
        className="h-svh min-w-0 overflow-hidden"
        onPointerDown={() => {
          menuWasOpen.current = isMenuOpen();
          dismissFloatingPanel(menuWasOpen.current);
        }}
        onClick={(event) => {
          // A click from the keyboard has no detail, and no pointer down before it.
          dismissFloatingPanel((event.detail > 0 && menuWasOpen.current) || isMenuOpen());
          menuWasOpen.current = false;
        }}
      >
        <WorkspaceHeader profile={profile} activePath={activePath} pageTitle={pageTitle} />
        <div
          className={cn(
            !fullWidthPage && "mx-auto",
            "flex min-h-0 w-full",
            !fullWidthPage && "max-w-[120rem]",
            "flex-1 flex-col overflow-auto",
          )}
        >
          {children}
        </div>
      </SidebarInset>
    </PageHeaderSlotProvider>
  );
}

/**
 * Workspace frame: collapsible sidebar, fixed header, and a content area that owns scrolling.
 * Pages that need their own fixed toolbars can fill the content height with `h-full`.
 */
export function AppShell({
  storagePrefix,
  initialPreferences,
  writePreferences,
  panelWidth,
  Link,
  texts,
  ...props
}: AppShellProps): React.JSX.Element {
  return (
    <PanelHostProvider Link={Link} texts={texts}>
      <SidebarStyleProvider
        storagePrefix={storagePrefix}
        initialPreferences={initialPreferences}
        writePreferences={writePreferences}
        panelWidth={panelWidth}
      >
        <PanelFrame {...props} />
      </SidebarStyleProvider>
    </PanelHostProvider>
  );
}
