"use client";

import { cn } from "@emk/ui-kit/lib/utils";
import { ChevronDown } from "lucide-react";
import {
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "../ui/sidebar";
import type { AppPanelDestination } from "./app-panel-types";
import { usePanelHost } from "./panel-host";
import { useAppPanelItemSelect } from "./use-app-panel-item-select";
import { useSidebarStyle } from "./use-sidebar-style";

/** Folds and unfolds the app's content below the destination. */
export interface NavItemContentToggle {
  /** The id of the element that holds the content. */
  contentId: string;
  expanded: boolean;
  expandLabel?: string;
  collapseLabel?: string;
  onToggle: () => void;
  /** The person selects the destination itself. */
  onSelect: () => void;
}

export function NavItem({
  destination,
  active,
  nested = false,
  contentToggle,
}: {
  destination: AppPanelDestination;
  active: boolean;
  nested?: boolean;
  contentToggle?: NavItemContentToggle;
}): React.JSX.Element {
  const { Link } = usePanelHost();
  const { isMobile } = useSidebar();
  const { onContentDestinationClick } = useSidebarStyle();
  const selectItem = useAppPanelItemSelect();
  const selectDestination = (): void => {
    contentToggle?.onSelect();
    // The rail has no room for the content, so a wide screen shows it in the full panel.
    if (contentToggle && !isMobile) onContentDestinationClick();
    else selectItem();
  };
  const Icon = destination.icon;
  const TrailingIcon = destination.trailingAction?.icon;

  if (destination.disabled) {
    const explanation = destination.disabledLabel ?? destination.label;
    return (
      <SidebarMenuItem data-destination-id={destination.id}>
        <span title={explanation} className="block">
          <SidebarMenuButton disabled tooltip={explanation} className="min-h-11 text-muted-foreground md:min-h-8">
            {Icon ? <Icon aria-hidden="true" /> : null}
            <span>{destination.label}</span>
          </SidebarMenuButton>
        </span>
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem data-destination-id={destination.id}>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip={destination.label}
        className={cn(
          "min-h-11 md:min-h-8",
          nested && "pl-7 text-xs",
          // Space for two controls. A plain `pr-14` loses against the space that the button keeps for one.
          contentToggle && TrailingIcon
            && "group-has-data-[sidebar=menu-action]/menu-item:pr-20 md:group-has-data-[sidebar=menu-action]/menu-item:pr-14",
        )}
      >
        <Link href={destination.href} aria-current={active ? "page" : undefined} onClick={selectDestination}>
          {Icon ? <Icon aria-hidden="true" /> : null}
          <span>{destination.label}</span>
        </Link>
      </SidebarMenuButton>
      {destination.trailingAction && TrailingIcon ? (
        <SidebarMenuAction
          type="button"
          showOnHover
          aria-label={destination.trailingAction.label}
          title={destination.trailingAction.label}
          onClick={destination.trailingAction.invoke}
          className={cn(
            "opacity-100 [@media(hover:hover)]:md:opacity-0 md:group-hover/menu-item:opacity-100 md:focus-visible:opacity-100",
            // Left of the toggle. Further away on a narrow screen, where the touch areas are larger.
            contentToggle && "right-12 md:right-7",
          )}
        >
          <TrailingIcon aria-hidden="true" />
        </SidebarMenuAction>
      ) : null}
      {contentToggle ? (
        <SidebarMenuAction
          type="button"
          aria-expanded={contentToggle.expanded}
          aria-controls={contentToggle.contentId}
          aria-label={`${contentToggle.expanded
            ? contentToggle.collapseLabel ?? "Collapse"
            : contentToggle.expandLabel ?? "Expand"} ${destination.label}`}
          onClick={contentToggle.onToggle}
        >
          <ChevronDown aria-hidden="true" className={contentToggle.expanded ? "" : "-rotate-90"} />
        </SidebarMenuAction>
      ) : null}
    </SidebarMenuItem>
  );
}
