"use client";

import type { ReactNode } from "react";
import { findActiveDestinationId } from "./app-panel-matching";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  useSidebar,
} from "../ui/sidebar";
import { SidebarToggle } from "./sidebar-toggle";
import { SIDEBAR_PEEK_CLASS } from "./sidebar-peek-zone";
import { useSidebarStyle } from "./use-sidebar-style";
import { NavSection } from "./nav-section";
import { ProfileSelector } from "./profile-selector";
import { profileDestinations } from "./app-panel-destinations";
import { usePanelHost } from "./panel-host";
import type {
  AppPanelBrand,
  AppPanelProfile,
  AppPanelSectionState,
} from "./app-panel-types";

interface AppSidebarProps {
  /** Shown when the profile has no selector. */
  brand?: AppPanelBrand;
  footer?: ReactNode;
  profile: AppPanelProfile;
  activePath: string;
  sectionState?: AppPanelSectionState;
}

export function AppSidebar({
  brand,
  footer,
  profile,
  activePath,
  sectionState,
}: AppSidebarProps): React.JSX.Element {
  const { texts } = usePanelHost();
  const { isMobile, toggleSidebar } = useSidebar();
  const { layout, visible, iconExpanded, floatOverPage, applyBorder } = useSidebarStyle();
  const overlay = visible && floatOverPage;
  const destinations = profileDestinations(profile);
  const activeDestinationId = findActiveDestinationId(
    activePath,
    destinations.map((destination) => ({
      destinationId: destination.id,
      href: destination.href,
      match: destination.match,
    })),
  );

  return (
    <Sidebar
      sheetTitle={texts.sheetTitle}
      sheetDescription={texts.sheetDescription}
      collapsible={!visible || overlay ? "offcanvas" : "icon"}
      className={SIDEBAR_PEEK_CLASS}
      data-layout={layout}
      data-panel-visible={visible ? "true" : "false"}
      data-icon-expanded={iconExpanded ? "true" : "false"}
      data-peek={overlay}
    >
      <SidebarHeader className="group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-1.5">
        <SidebarToggle>
          {brand && !profile.selector ? (
            <a
              href={brand.href}
              title={brand.title}
              className="min-w-0 flex-1 truncate rounded-md px-1 text-sm font-semibold text-sidebar-foreground outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:hidden"
            >
              {brand.label}
            </a>
          ) : null}
        </SidebarToggle>
      </SidebarHeader>
      <SidebarContent>
        {profile.selector ? (
          <div className="px-2 group-data-[collapsible=icon]:hidden">
            <ProfileSelector activeProfileId={profile.id} selector={profile.selector} />
          </div>
        ) : null}
        {profile.sections.map((section) => (
          <NavSection
            key={`${profile.id}:${section.id}`}
            section={section}
            activeDestinationId={activeDestinationId}
            profileId={profile.id}
            sectionState={sectionState}
          />
        ))}
      </SidebarContent>
      {footer ? (
        <SidebarFooter>
          <div className="flex items-center gap-2 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-center">{footer}</div>
        </SidebarFooter>
      ) : null}
      {visible ? (
        <SidebarRail
          aria-label={texts.border}
          title={texts.border}
          onClick={(event) => {
            if (isMobile) {
              toggleSidebar();
              return;
            }
            event.preventDefault();
            applyBorder();
          }}
        />
      ) : null}
    </Sidebar>
  );
}
