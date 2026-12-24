"use client";

import { ChevronDown, MoreHorizontal, Plus, Search } from "lucide-react";
import { SidebarGroupAction, SidebarGroupLabel } from "../ui/sidebar";
import type {
  AppPanelNamedAction,
  AppPanelSectionActions,
} from "./app-panel-types";

function trailingAction(
  actions: AppPanelSectionActions | undefined,
): { action: AppPanelNamedAction; icon: typeof Search } | undefined {
  if (actions?.search) return { action: actions.search, icon: Search };
  if (actions?.create) return { action: actions.create, icon: Plus };
  if (actions?.manage) return { action: actions.manage, icon: MoreHorizontal };
  if (actions?.browse) return { action: actions.browse, icon: MoreHorizontal };
  return undefined;
}

interface SectionHeadingProps {
  label: string;
  expanded: boolean;
  active: boolean;
  actions?: AppPanelSectionActions;
  actionRef?: React.RefObject<HTMLButtonElement | null>;
  onToggle: () => void;
  onSearch: () => void;
  expandLabel?: string;
  collapseLabel?: string;
}

export function SectionHeading({
  label,
  expanded,
  active,
  actions,
  actionRef,
  onToggle,
  onSearch,
  expandLabel = "Expand",
  collapseLabel = "Collapse",
}: SectionHeadingProps): React.JSX.Element {
  const trailing = trailingAction(actions);
  const ActionIcon = trailing?.icon;
  const invokeAction = (): void => {
    trailing?.action.invoke();
    if (trailing?.action === actions?.search) onSearch();
  };

  return (
    <>
      <SidebarGroupLabel asChild>
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={`${expanded ? collapseLabel : expandLabel} ${label}`}
          onClick={onToggle}
          className="min-h-11 cursor-pointer w-full gap-1 pr-8 text-left md:min-h-8"
        >
          <ChevronDown
            aria-hidden="true"
            className={expanded ? "" : "-rotate-90"}
          />
          <span>{label}</span>
        </button>
      </SidebarGroupLabel>
      {trailing && ActionIcon ? (
        <SidebarGroupAction
          ref={actionRef}
          type="button"
          aria-label={trailing.action.label}
          title={trailing.action.label}
          data-testid={`section-action-${trailing.action.id}`}
          data-action-visibility={active ? "active" : "responsive"}
          onClick={invokeAction}
          className={active
            ? "opacity-100"
            : "opacity-100 [@media(hover:hover)]:md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 md:focus-visible:opacity-100"}
        >
          <ActionIcon aria-hidden="true" />
        </SidebarGroupAction>
      ) : null}
    </>
  );
}
