"use client";

import { useState, type ReactNode, type Ref } from "react";
import { ChevronDown, PanelLeft } from "lucide-react";
import { Button } from "@emk/ui-kit/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@emk/ui-kit/ui/dropdown-menu";
import { useSidebar } from "../ui/sidebar";
import { cn } from "@emk/ui-kit/lib/utils";
import { usePanelHost, type AppPanelTexts } from "./panel-host";
import type { SidebarLayout } from "./sidebar-preferences";
import { useSidebarStyle } from "./use-sidebar-style";

const MODES: readonly SidebarLayout[] = ["expanded", "icon"];

const MODE_TEXTS = {
  expanded: "expanded",
  icon: "iconsOnly",
} as const satisfies Record<SidebarLayout, keyof AppPanelTexts>;

function isLayout(value: string): value is SidebarLayout {
  return (MODES as readonly string[]).includes(value);
}

interface SidebarToggleProps {
  /** Shows the chevron that opens the display mode menu. Right-click on the toggle opens it too. */
  showMenuButton?: boolean;
  /** Extra classes for the chevron that opens the display mode menu. */
  menuButtonClassName?: string;
  className?: string;
  /** The button that shows and hides the panel. */
  buttonRef?: Ref<HTMLButtonElement>;
  /** Placed between the toggle and the chevron, e.g. the app name. */
  children?: ReactNode;
}

/** Sidebar toggle with a menu to pick expanded or icons-only, and hide-on-item. */
export function SidebarToggle({
  showMenuButton = true,
  menuButtonClassName,
  className,
  buttonRef,
  children,
}: SidebarToggleProps): React.JSX.Element {
  const { texts } = usePanelHost();
  const { toggleSidebar, isMobile } = useSidebar();
  const {
    layout,
    visible,
    edgeReveal,
    setEdgeReveal,
    floatOverPage,
    setFloatOverPage,
    hideOnItemSelect,
    setHideOnItemSelect,
    setLayout,
    toggleIcon,
  } = useSidebarStyle();
  const [menuOpen, setMenuOpen] = useState(false);
  const canPickMode = !isMobile;
  const menuLabel = texts.displayMenu;

  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <div
        className={cn(
          "flex items-center gap-0.5",
          "group-data-[collapsible=icon]:w-full group-data-[collapsible=icon]:justify-center",
          className,
        )}
      >
        <div className="relative">
          <Button
            ref={buttonRef}
            type="button"
            variant="ghost"
            size="icon"
            className="h-11 w-11 cursor-pointer md:h-8 md:w-8"
            aria-label={texts.toggle}
            title={texts.toggle}
            onClick={() => {
              if (isMobile) {
                toggleSidebar();
                return;
              }
              toggleIcon();
            }}
            onContextMenu={(event) => {
              if (canPickMode) {
                event.preventDefault();
                setMenuOpen(true);
              }
            }}
          >
            <PanelLeft aria-hidden="true" />
          </Button>
          <DropdownMenuTrigger asChild>
            <span aria-hidden="true" tabIndex={-1} className="pointer-events-none absolute inset-0" />
          </DropdownMenuTrigger>
        </div>
        {children}
        {showMenuButton && canPickMode ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn("h-6 w-6 cursor-pointer text-muted-foreground", menuButtonClassName)}
            aria-label={menuLabel}
            title={menuLabel}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </div>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel>{menuLabel}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={visible ? layout : ""}
          onValueChange={(value) => {
            if (isLayout(value)) {
              setLayout(value);
            }
          }}
        >
          {MODES.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {texts[MODE_TEXTS[option]]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={floatOverPage || hideOnItemSelect}
          disabled={floatOverPage}
          onCheckedChange={(checked) => setHideOnItemSelect(checked === true)}
        >
          {texts.hideOnItem}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={floatOverPage}
          onCheckedChange={(checked) => setFloatOverPage(checked === true)}
        >
          {texts.floatOverPage}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={edgeReveal}
          onCheckedChange={(checked) => setEdgeReveal(checked === true)}
        >
          {texts.edgeOpener}
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
