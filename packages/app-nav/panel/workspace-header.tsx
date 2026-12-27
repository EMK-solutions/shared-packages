"use client";

import { findActiveDestinationId } from "./app-panel-matching";
import { Separator } from "@emk/ui-kit/ui/separator";
import { cn } from "@emk/ui-kit/lib/utils";
import { PageHeaderSlotTarget, PageHeaderTitleTarget } from "./page-header-slot";
import { SidebarToggle } from "./sidebar-toggle";
import { PANEL_OPENER } from "./use-panel-focus";
import { useSidebarStyle } from "./use-sidebar-style";
import { profileDestinations } from "./app-panel-destinations";
import type { AppPanelProfile } from "./app-panel-types";

export function WorkspaceHeader({
  profile,
  activePath,
  pageTitle,
}: {
  profile: AppPanelProfile;
  activePath: string;
  /** Wins over the label of the active destination, unless it is empty. */
  pageTitle?: string;
}): React.JSX.Element {
  const { visible, headerToggleRef } = useSidebarStyle();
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
  const title = pageTitle || (activeProfileDestination?.label ?? profile.label);
  // A shown panel has its own toggle on a wide screen. CSS decides, because the server does not know the width.
  const narrowOnly = visible && "md:hidden";

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-3 md:px-4">
      <div {...PANEL_OPENER} className={cn("-ml-1.5", narrowOnly)}>
        {/* The key removes an open display menu together with its hidden button. Without it, the closing menu jumps to the corner. */}
        <SidebarToggle key={String(visible)} buttonRef={headerToggleRef} menuButtonClassName="max-md:hidden" />
      </div>
      <Separator orientation="vertical" className={cn("h-4", narrowOnly)} />
      <PageHeaderTitleTarget>
        <h1 className="truncate text-base font-semibold text-foreground">{title}</h1>
      </PageHeaderTitleTarget>
      <PageHeaderSlotTarget className="ml-auto flex shrink-0 items-center gap-2" />
    </header>
  );
}
