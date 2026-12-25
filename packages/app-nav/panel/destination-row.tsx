"use client";

import { useId } from "react";
import type { AppPanelDestination, AppPanelSectionState } from "./app-panel-types";
import { DestinationChildren } from "./destination-children";
import { NavItem } from "./nav-item";
import { useContentExpanded } from "./use-content-expanded";

interface DestinationRowProps {
  destination: AppPanelDestination;
  activeDestinationId?: string;
  searchQuery: string | null;
  profileId: string;
  sectionState?: AppPanelSectionState;
}

/** A destination of a section, with its child list and the app's own content below it. */
export function DestinationRow({
  destination,
  activeDestinationId,
  searchQuery,
  profileId,
  sectionState,
}: DestinationRowProps): React.JSX.Element {
  const contentId = useId();
  const active = destination.id === activeDestinationId;
  const { expanded, toggle, showActive } = useContentExpanded({ sectionState, profileId, destination, active });
  const content = destination.disabled ? undefined : destination.content;

  return (
    <>
      <NavItem
        destination={destination}
        active={active}
        contentToggle={content ? {
          contentId,
          expanded,
          expandLabel: content.expandLabel,
          collapseLabel: content.collapseLabel,
          onToggle: toggle,
          onSelect: showActive,
        } : undefined}
      />
      {destination.children ? (
        <DestinationChildren
          list={destination.children}
          activeDestinationId={activeDestinationId}
          searchQuery={searchQuery}
        />
      ) : null}
      {content ? (
        // Always there, so `aria-controls` has a target. No `overflow` class: the panel is the only scroll area.
        <li hidden={!expanded} className="group-data-[collapsible=icon]:hidden">
          <div id={contentId} role="group" aria-label={destination.label}>
            {expanded ? content.body : null}
          </div>
        </li>
      ) : null}
    </>
  );
}
