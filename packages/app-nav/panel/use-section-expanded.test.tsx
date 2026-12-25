// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSectionExpanded } from "./use-section-expanded";

describe("useSectionExpanded", () => {
  it("reads and writes an independent preference", () => {
    const sectionState = {
      readExpanded: vi.fn(() => false),
      writeExpanded: vi.fn(),
    };
    const { result } = renderHook(() => useSectionExpanded({
      sectionState,
      profileId: "core",
      sectionId: "workspace",
      defaultExpanded: true,
    }));
    expect(result.current.expanded).toBe(false);
    act(result.current.toggle);
    expect(sectionState.writeExpanded).toHaveBeenCalledWith(
      "core", "workspace", true,
    );
  });

  it("expands for an active visit without writing, then collapses without navigation", () => {
    const sectionState = {
      readExpanded: vi.fn(() => false),
      writeExpanded: vi.fn(),
    };
    const { result, rerender } = renderHook(
      ({ activeDestinationId }: { activeDestinationId?: string }) =>
        useSectionExpanded({
          sectionState,
          profileId: "core",
          sectionId: "workspace",
          defaultExpanded: false,
          activeDestinationId,
        }),
      { initialProps: { activeDestinationId: "products" } },
    );
    expect(result.current.expanded).toBe(true);
    expect(sectionState.writeExpanded).not.toHaveBeenCalled();
    act(result.current.toggle);
    expect(result.current.expanded).toBe(false);
    rerender({ activeDestinationId: "projects" });
    expect(result.current.expanded).toBe(true);
  });

  it("keeps the default of the first render", () => {
    const { result, rerender } = renderHook(
      ({ defaultExpanded }: { defaultExpanded: boolean }) =>
        useSectionExpanded({ profileId: "core", sectionId: "workspace", defaultExpanded }),
      { initialProps: { defaultExpanded: false } },
    );
    rerender({ defaultExpanded: true });
    expect(result.current.expanded).toBe(false);
  });
});
