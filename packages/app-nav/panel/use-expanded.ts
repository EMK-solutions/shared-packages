"use client";

import { useState } from "react";

interface UseExpandedInput {
  /** Runs once, for the first state. */
  readStored: () => boolean | undefined;
  writeStored: (expanded: boolean) => void;
  /** Counts on every render until there is a choice of the person or a stored one. */
  defaultExpanded: boolean;
  /** Set while the active destination is one that unfolds this part of the panel. */
  activeDestinationId?: string;
}

export interface ExpandedState {
  expanded: boolean;
  /** The choice of the person. It is stored, and folding wins over an active destination. */
  toggle: () => void;
  /** Lets the active destination unfold this again, after the person folded it. Stores nothing. */
  showActive: () => void;
}

/** Whether a part of the panel is unfolded: the stored choice, or an active destination in it. */
export function useExpanded({
  readStored,
  writeStored,
  defaultExpanded,
  activeDestinationId,
}: UseExpandedInput): ExpandedState {
  const [preferred, setPreferred] = useState(readStored);
  const [dismissedActiveId, setDismissedActiveId] = useState<string>();
  const activeVisitExpands = activeDestinationId !== undefined
    && dismissedActiveId !== activeDestinationId;
  const expanded = activeVisitExpands || (preferred ?? defaultExpanded);

  const toggle = (): void => {
    const next = !expanded;
    setPreferred(next);
    setDismissedActiveId(next ? undefined : activeDestinationId);
    writeStored(next);
  };
  const showActive = (): void => setDismissedActiveId(undefined);

  return { expanded, toggle, showActive };
}
