"use client";

import { useCallback, useEffect, useRef } from "react";
import { writeSidebarChange } from "./sidebar-cookies";
import type { SidebarPreferences } from "./sidebar-preferences";

/** Stores a change of the layout: with `writePreferences`, which gets all values, or in the cookies of the prefix. */
export function usePreferenceStore({
  storagePrefix,
  initialPreferences,
  writePreferences,
}: {
  storagePrefix: string;
  initialPreferences: SidebarPreferences;
  writePreferences?: (preferences: SidebarPreferences) => void;
}): (change: Partial<SidebarPreferences>) => void {
  // A ref, so two changes before one render do not lose the first.
  const current = useRef(initialPreferences);
  // An app often passes a new function on each render. The returned function stays the same then.
  const writer = useRef(writePreferences);
  useEffect(() => {
    writer.current = writePreferences;
  }, [writePreferences]);

  return useCallback((change: Partial<SidebarPreferences>) => {
    current.current = { ...current.current, ...change };
    if (writer.current) {
      writer.current(current.current);
    } else {
      writeSidebarChange(storagePrefix, change);
    }
  }, [storagePrefix]);
}
