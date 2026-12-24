"use client";

import { Fragment, useRef, useState } from "react";
import { SidebarGroup, SidebarMenu } from "../ui/sidebar";
import { DestinationChildren } from "./destination-children";
import { NavItem } from "./nav-item";
import { SectionHeading } from "./section-heading";
import { SectionSearch } from "./section-search";
import { sectionDestinations } from "./app-panel-destinations";
import type {
  AppPanelSection,
  AppPanelSectionState,
} from "./app-panel-types";
import { useSectionExpanded } from "./use-section-expanded";

export function NavSection({
  section,
  activeDestinationId,
  profileId = "default",
  sectionState,
}: {
  section: AppPanelSection;
  activeDestinationId?: string;
  profileId?: string;
  sectionState?: AppPanelSectionState;
}): React.JSX.Element {
  const sectionActiveDestinationId = sectionDestinations(section)
    .some((destination) => destination.id === activeDestinationId)
    ? activeDestinationId
    : undefined;
  const { expanded, toggle } = useSectionExpanded({
    sectionState,
    profileId,
    sectionId: section.id,
    defaultExpanded: section.defaultExpanded ?? false,
    activeDestinationId: sectionActiveDestinationId,
  });
  const [searchQuery, setSearchQuery] = useState<string | null>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const searchableList = section.destinations
    .map((destination) => destination.children)
    .find((children) => children !== undefined);
  const closeSearch = (): void => {
    setSearchQuery(null);
    requestAnimationFrame(() => actionRef.current?.focus());
  };

  return (
    <SidebarGroup className="group" data-section-id={section.id}>
      <SectionHeading
        label={section.label}
        expanded={expanded}
        active={sectionActiveDestinationId !== undefined}
        actions={section.actions}
        actionRef={actionRef}
        onToggle={toggle}
        onSearch={() => {
          setSearchQuery("");
          if (!expanded) toggle();
        }}
        expandLabel={section.expandLabel}
        collapseLabel={section.collapseLabel}
      />
      {expanded ? (
        <>
          {searchQuery !== null && searchableList ? (
            <SectionSearch
              label={searchableList.searchLabel}
              clearLabel={searchableList.clearSearchLabel}
              value={searchQuery}
              onChange={setSearchQuery}
              onClose={closeSearch}
            />
          ) : null}
          <SidebarMenu>
            {section.destinations.map((destination) => (
              <Fragment key={destination.id}>
                <NavItem
                  destination={destination}
                  active={destination.id === activeDestinationId}
                />
                {destination.children ? (
                  <DestinationChildren
                    list={destination.children}
                    activeDestinationId={activeDestinationId}
                    searchQuery={searchQuery}
                  />
                ) : null}
              </Fragment>
            ))}
          </SidebarMenu>
        </>
      ) : null}
    </SidebarGroup>
  );
}
