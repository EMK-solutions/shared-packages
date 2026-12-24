"use client";

import type { AppPanelProfileSelector } from "./app-panel-types";

export function ProfileSelector({
  activeProfileId,
  selector,
}: {
  activeProfileId: string;
  selector: AppPanelProfileSelector;
}): React.JSX.Element {
  return (
    <div role="group" aria-label={selector.label} className="flex min-w-0 gap-1 rounded-md bg-sidebar-accent p-1">
      {selector.options.map((option) => {
        const active = option.profileId === activeProfileId;
        return (
          <button
            key={option.profileId}
            type="button"
            aria-pressed={active}
            className="min-h-11 min-w-0 flex-1 cursor-pointer truncate rounded px-2 py-1 text-left text-sm font-medium text-sidebar-foreground outline-hidden focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-pressed:bg-sidebar aria-pressed:shadow-xs md:min-h-8"
            onClick={option.selectAction.invoke}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
