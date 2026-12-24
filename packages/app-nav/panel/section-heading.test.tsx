// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar, SidebarProvider } from "../ui/sidebar";
import { SectionHeading } from "./section-heading";

afterEach(cleanup);
beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

function renderHeading(active = false): void {
  render(
    <SidebarProvider open onToggle={() => undefined}>
      <Sidebar>
        <SectionHeading
          label="Workspace"
          expanded
          active={active}
          actions={{
            search: { id: "search-workspace", label: "Search Workspace", invoke: vi.fn() },
          }}
          onToggle={vi.fn()}
          onSearch={vi.fn()}
        />
      </Sidebar>
    </SidebarProvider>,
  );
}

describe("SectionHeading", () => {
  it("exposes expanded state and one keyboard-focusable action", () => {
    renderHeading();
    expect(screen.getByRole("button", { name: "Collapse Workspace" })
      .getAttribute("aria-expanded")).toBe("true");
    const action = screen.getByRole("button", { name: "Search Workspace" });
    action.focus();
    expect(document.activeElement).toBe(action);
    expect(action.className).toContain("group-hover:opacity-100");
    expect(action.className).toContain("group-focus-within:opacity-100");
    expect(action.className).toContain("opacity-100");
  });

  it("keeps an active section action visible and separates it from collapse", () => {
    renderHeading(true);
    const toggle = screen.getByRole("button", { name: "Collapse Workspace" });
    const action = screen.getByRole("button", { name: "Search Workspace" });
    expect(action.getAttribute("data-action-visibility")).toBe("active");
    fireEvent.click(action);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });
});
