"use client";

import {
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "../ui/sidebar";
import type { AppPanelDestination } from "./app-panel-types";
import { usePanelHost } from "./panel-host";
import { useSidebarStyle } from "./use-sidebar-style";

export function NavItem({
  destination,
  active,
  nested = false,
}: {
  destination: AppPanelDestination;
  active: boolean;
  nested?: boolean;
}): React.JSX.Element {
  const { Link } = usePanelHost();
  const { isMobile, setOpenMobile } = useSidebar();
  const { onDestinationClick } = useSidebarStyle();
  const closePanel = (): void => {
    // The sheet of a narrow screen is not the stored panel, so only a wide screen changes that one.
    if (isMobile) setOpenMobile(false);
    else onDestinationClick();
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
        className={`min-h-11 md:min-h-8 ${nested ? "pl-7 text-xs" : ""}`}
      >
        <Link href={destination.href} aria-current={active ? "page" : undefined} onClick={closePanel}>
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
          className="opacity-100 [@media(hover:hover)]:md:opacity-0 md:group-hover/menu-item:opacity-100 md:focus-visible:opacity-100"
        >
          <TrailingIcon aria-hidden="true" />
        </SidebarMenuAction>
      ) : null}
    </SidebarMenuItem>
  );
}
