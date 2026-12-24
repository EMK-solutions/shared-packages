"use client";

import { findActiveDestinationId } from "./app-panel-matching";
import { Separator } from "@emk/ui-kit/ui/separator";
import { useSidebar } from "../ui/sidebar";
import { PageHeaderSlotTarget } from "./page-header-slot";
import { SidebarToggle } from "./sidebar-toggle";
import { useSidebarStyle } from "./use-sidebar-style";
import { profileDestinations } from "./app-panel-destinations";
import type { AppPanelProfile } from "./app-panel-types";

export function WorkspaceHeader({
  profile,
  activePath,
}: {
  profile: AppPanelProfile;
  activePath: string;
}): React.JSX.Element {
  const { isMobile } = useSidebar();
  const { visible } = useSidebarStyle();
  const destinations = profileDestinations(profile);
  const activeProfileDestinationId = findActiveDestinationId(
    activePath,
    destinations.map((destination) => ({
      destinationId: destination.id,
      href: destination.href,
      match: destination.match,
    })),
  );
  const activeProfileDestination = destinations.find((destination) => destination.id === activeProfileDestinationId);
  const title = activeProfileDestination?.label ?? profile.label;
  const showToggle = isMobile || !visible;

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-3 md:px-4">
      {showToggle ? (
        <>
          <SidebarToggle className="-ml-1.5" />
          <Separator orientation="vertical" className="h-4" />
        </>
      ) : null}
      <h1 className="truncate text-base font-semibold text-foreground">{title}</h1>
      <PageHeaderSlotTarget className="ml-auto flex items-center gap-2" />
    </header>
  );
}
