"use client";

import { SidebarMenuButton, SidebarMenuItem } from "../ui/sidebar";
import { NavItem } from "./nav-item";
import type { AppPanelChildList } from "./app-panel-types";

interface DestinationChildrenProps {
  list: AppPanelChildList;
  activeDestinationId?: string;
  searchQuery: string | null;
}

export function DestinationChildren({
  list,
  activeDestinationId,
  searchQuery,
}: DestinationChildrenProps): React.JSX.Element {
  const normalized = searchQuery?.trim().toLocaleLowerCase();
  const rows = searchQuery === null
    ? list.visible
    : list.available.filter((row) =>
      normalized === "" || row.label.toLocaleLowerCase().includes(normalized ?? ""));

  if (list.loading) {
    return (
      <SidebarMenuItem>
        <span role="status" className="block px-7 py-2 text-xs text-muted-foreground">
          {list.loadingLabel}
        </span>
      </SidebarMenuItem>
    );
  }

  return (
    <>
      {list.error ? (
        <SidebarMenuItem>
          <div role="alert" className="px-7 py-1 text-xs text-destructive">
            <span>{list.error}</span>
            {list.retryAction ? (
              <button type="button" className="ml-2 cursor-pointer underline" onClick={list.retryAction.invoke}>
                {list.retryAction.label}
              </button>
            ) : null}
          </div>
        </SidebarMenuItem>
      ) : null}
      {!list.error && rows.length === 0 ? (
        <SidebarMenuItem>
          <span className="block px-7 py-1 text-xs text-muted-foreground">
            {searchQuery === null ? list.emptyLabel : list.noMatchesLabel}
          </span>
        </SidebarMenuItem>
      ) : null}
      {!list.error ? rows.map((row) => (
        <NavItem
          key={row.id}
          destination={row}
          active={row.id === activeDestinationId}
          nested
        />
      )) : null}
      <SidebarMenuItem>
        <SidebarMenuButton
          type="button"
          onClick={list.browseAction.invoke}
          className="pl-7 text-xs text-muted-foreground"
        >
          <span>{list.browseAction.label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </>
  );
}
