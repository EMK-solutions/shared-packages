"use client";

import { useState } from "react";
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
  // A section keeps the default of its first render.
  const [firstDefaultExpanded] = useState(defaultExpanded);
  const { expanded, toggle } = useExpanded({
    readStored: () => sectionState?.readExpanded(profileId, sectionId),
    writeStored: (next) => sectionState?.writeExpanded(profileId, sectionId, next),
    defaultExpanded: firstDefaultExpanded,
    activeDestinationId,
  });

  return { expanded, toggle };
}
