// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar, SidebarMenu, SidebarProvider } from "../ui/sidebar";
import { DestinationChildren } from "./destination-children";
import type { AppPanelChildList } from "./app-panel-types";

afterEach(cleanup);
beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

function list(overrides: Partial<AppPanelChildList> = {}): AppPanelChildList {
  return {
    available: [],
    visible: [],
    browseAction: { id: "browse", label: "Browse all", invoke: vi.fn() },
    loadingLabel: "Loading projects",
    emptyLabel: "No projects",
    noMatchesLabel: "No matching project",
    searchLabel: "Search projects",
    clearSearchLabel: "Clear search",
    ...overrides,
  };
}

function renderList(value: AppPanelChildList, searchQuery: string | null = null): void {
  render(
    <SidebarProvider open onToggle={() => undefined}>
      <Sidebar>
        <SidebarMenu>
          <DestinationChildren list={value} searchQuery={searchQuery} />
        </SidebarMenu>
      </Sidebar>
    </SidebarProvider>,
  );
}

describe("DestinationChildren", () => {
  it("renders loading, error with retry, and empty states", () => {
    const retry = vi.fn();
    renderList(list({ loading: true }));
    expect(screen.getByRole("status").textContent).toBe("Loading projects");
    cleanup();
    renderList(list({
      error: "Could not load",
      retryAction: { id: "retry", label: "Retry", invoke: retry },
    }));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
    cleanup();
    renderList(list());
    expect(screen.getByText("No projects")).toBeTruthy();
  });

  it("filters all rows and preserves Browse all on no match", () => {
    renderList(list({
      available: [{ id: "web", label: "Website", href: "/projects/web" }],
      visible: [],
    }), "mobile");
    expect(screen.getByText("No matching project")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Browse all" })).toBeTruthy();
  });
});
