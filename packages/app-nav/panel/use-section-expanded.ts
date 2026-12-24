"use client";

import { useState } from "react";
import type { AppPanelSectionState } from "./app-panel-types";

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
  const [preferred, setPreferred] = useState(
    () => sectionState?.readExpanded(profileId, sectionId) ?? defaultExpanded,
  );
  const [dismissedActiveId, setDismissedActiveId] = useState<string>();
  const activeVisitExpands = activeDestinationId !== undefined
    && dismissedActiveId !== activeDestinationId;
  const expanded = activeVisitExpands || preferred;

  const toggle = (): void => {
    const next = !expanded;
    setPreferred(next);
    setDismissedActiveId(next ? undefined : activeDestinationId);
    sectionState?.writeExpanded(profileId, sectionId, next);
  };

  return { expanded, toggle };
}
