"use client";

import type { AppPanelDestination, AppPanelSectionState } from "./app-panel-types";
import { useExpanded, type ExpandedState } from "./use-expanded";

interface UseContentExpandedInput {
  sectionState?: AppPanelSectionState;
  profileId: string;
  destination: AppPanelDestination;
  /** This destination itself is active, not a row of its child list. */
  active: boolean;
}

/** Whether the app's content below a destination is unfolded. */
export function useContentExpanded({
  sectionState,
  profileId,
  destination,
  active,
}: UseContentExpandedInput): ExpandedState {
  return useExpanded({
    readStored: () => sectionState?.readContentExpanded?.(profileId, destination.id),
    writeStored: (expanded) => sectionState?.writeContentExpanded?.(profileId, destination.id, expanded),
    defaultExpanded: destination.content?.defaultExpanded ?? false,
    activeDestinationId: active ? destination.id : undefined,
  });
}
