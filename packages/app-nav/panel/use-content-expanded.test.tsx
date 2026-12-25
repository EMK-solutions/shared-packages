// @vitest-environment jsdom

import { act, renderHook, type RenderHookResult } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AppPanelContent, AppPanelSectionState } from "./app-panel-types";
import { useContentExpanded } from "./use-content-expanded";
import type { ExpandedState } from "./use-expanded";

function stateWith(stored: boolean | undefined): AppPanelSectionState & {
  writeContentExpanded: ReturnType<typeof vi.fn<NonNullable<AppPanelSectionState["writeContentExpanded"]>>>;
} {
  return {
    readExpanded: () => undefined,
    writeExpanded: vi.fn(),
    readContentExpanded: vi.fn(() => stored),
    writeContentExpanded: vi.fn<NonNullable<AppPanelSectionState["writeContentExpanded"]>>(),
  };
}

function renderContent({ sectionState, defaultExpanded, active = false }: {
  sectionState?: AppPanelSectionState;
  defaultExpanded?: boolean;
  active?: boolean;
}): RenderHookResult<ExpandedState, { active: boolean }> {
  return renderHook(
    (props: { active: boolean }) => useContentExpanded({
      sectionState,
      profileId: "core",
      destination: { id: "library", label: "Library", href: "/library", content: { body: "Shelf list", defaultExpanded } },
      active: props.active,
    }),
    { initialProps: { active } },
  );
}

describe("useContentExpanded", () => {
  it.each([true, false])("prefers the stored value %s over the default", (stored) => {
    const sectionState = stateWith(stored);
    const { result } = renderContent({ sectionState, defaultExpanded: !stored });
    expect(result.current.expanded).toBe(stored);
    expect(sectionState.readContentExpanded).toHaveBeenCalledWith("core", "library");
  });

  it("uses the default when nothing is stored or the app does not read it", () => {
    const sectionOnly: AppPanelSectionState = { readExpanded: () => false, writeExpanded: vi.fn() };
    for (const sectionState of [stateWith(undefined), sectionOnly]) {
      expect(renderContent({ sectionState, defaultExpanded: true }).result.current.expanded).toBe(true);
      expect(renderContent({ sectionState }).result.current.expanded).toBe(false);
    }
  });

  it.each([
    { stored: undefined, expanded: true },
    { stored: false, expanded: false },
  ])("uses the default of content that comes later, with $stored stored", ({ stored, expanded }) => {
    const sectionState = stateWith(stored);
    const { result, rerender } = renderHook(
      ({ content }: { content?: AppPanelContent }) => useContentExpanded({
        sectionState,
        profileId: "core",
        destination: { id: "library", label: "Library", href: "/library", content },
        active: false,
      }),
      { initialProps: {} },
    );
    expect(result.current.expanded).toBe(false);
    rerender({ content: { body: "Shelf list", defaultExpanded: true } });
    expect(result.current.expanded).toBe(expanded);
    expect(sectionState.writeContentExpanded).not.toHaveBeenCalled();
  });

  it("unfolds for the active destination without a write, and returns to the stored choice", () => {
    const sectionState = stateWith(false);
    const { result, rerender } = renderContent({ sectionState, active: true });
    expect(result.current.expanded).toBe(true);
    rerender({ active: false });
    expect(result.current.expanded).toBe(false);
    expect(sectionState.writeContentExpanded).not.toHaveBeenCalled();
  });

  it("stores what the toggle does", () => {
    const sectionState = stateWith(false);
    const { result } = renderContent({ sectionState });
    act(() => result.current.toggle());
    expect(result.current.expanded).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.expanded).toBe(false);
    expect(sectionState.writeContentExpanded.mock.calls).toEqual([
      ["core", "library", true],
      ["core", "library", false],
    ]);
  });

  it("stays folded while active until the destination is selected", () => {
    const sectionState = stateWith(true);
    const { result, rerender } = renderContent({ sectionState, active: true });
    act(() => result.current.toggle());
    rerender({ active: true });
    expect(result.current.expanded).toBe(false);
    act(() => result.current.showActive());
    expect(result.current.expanded).toBe(true);
    // Only the fold is stored, and it counts again when another destination is active.
    expect(sectionState.writeContentExpanded.mock.calls).toEqual([["core", "library", false]]);
    rerender({ active: false });
    expect(result.current.expanded).toBe(false);
  });

  it("works without a store of the app", () => {
    const { result } = renderContent({});
    act(() => result.current.toggle());
    expect(result.current.expanded).toBe(true);
  });
});
