"use client";

import type { AppPanelSectionState } from "./app-panel-types";
import { useExpanded } from "./use-expanded";

interface UseSectionExpandedInput {
  sectionState?: AppPanelSectionState;
  profileId: string;
  sectionId: string;
  defaultExpanded: boolean;
  activeDestinationId?: string;
}

export interface SectionExpandedState {
  expanded: boolean;
  toggle: () => void;
}

export function useSectionExpanded({
  sectionState,
  profileId,
  sectionId,
  defaultExpanded,
  activeDestinationId,
}: UseSectionExpandedInput): SectionExpandedState {
  const { expanded, toggle } = useExpanded({
    readStored: () => sectionState?.readExpanded(profileId, sectionId),
    writeStored: (next) => sectionState?.writeExpanded(profileId, sectionId, next),
    defaultExpanded,
    activeDestinationId,
  });

  return { expanded, toggle };
}
