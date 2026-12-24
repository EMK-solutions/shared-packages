import { describe, expect, it } from "vitest";
import {
  hidesPanelOnDestination,
  shouldHideFloatingPanelOnPagePointer,
} from "./sidebar-preferences";

describe("hidesPanelOnDestination", () => {
  it("hides when either flag is on", () => {
    expect(hidesPanelOnDestination(false, false)).toBe(false);
    expect(hidesPanelOnDestination(true, false)).toBe(true);
    expect(hidesPanelOnDestination(false, true)).toBe(true);
  });
});

describe("shouldHideFloatingPanelOnPagePointer", () => {
  it("hides a shown floating panel when no menu is open", () => {
    expect(shouldHideFloatingPanelOnPagePointer(true, true, false)).toBe(true);
  });

  it("leaves a docked panel, a hidden panel, and an open menu", () => {
    expect(shouldHideFloatingPanelOnPagePointer(false, true, false)).toBe(false);
    expect(shouldHideFloatingPanelOnPagePointer(true, false, false)).toBe(false);
    expect(shouldHideFloatingPanelOnPagePointer(true, true, true)).toBe(false);
  });
});
