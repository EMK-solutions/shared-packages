// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "../ui/sidebar";
import { NavSection } from "./nav-section";
import { DEFAULT_SIDEBAR_PREFERENCES } from "./sidebar-preferences";
import { SidebarStyleProvider } from "./use-sidebar-style";

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

afterEach(cleanup);

describe("NavSection", () => {
  it("renders its profile rows and marks the active row", () => {
    render(
      <SidebarStyleProvider storagePrefix="test" initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}>
        <Sidebar>
          <NavSection
            activeDestinationId="projects"
            section={{
              id: "workspace",
              label: "Workspace",
              destinations: [
                { id: "products", label: "Products", href: "/products" },
                { id: "projects", label: "Projects", href: "/projects" },
              ],
            }}
          />
        </Sidebar>
      </SidebarStyleProvider>,
    );

    expect(screen.getByText("Workspace")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Projects" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Products" }).getAttribute("aria-current")).toBeNull();
  });

  it("expands an active visit and collapses without changing the route", () => {
    window.history.replaceState(null, "", "/projects");
    const sectionState = {
      readExpanded: vi.fn(() => false),
      writeExpanded: vi.fn(),
    };
    render(
      <SidebarStyleProvider storagePrefix="test" initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}>
        <Sidebar>
          <NavSection
            profileId="core"
            activeDestinationId="projects"
            sectionState={sectionState}
            section={{
              id: "workspace",
              label: "Workspace",
              destinations: [{ id: "projects", label: "Projects", href: "/projects" }],
            }}
          />
        </Sidebar>
      </SidebarStyleProvider>,
    );
    expect(screen.getByRole("link", { name: "Projects" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Collapse Workspace" }));
    expect(screen.queryByRole("link", { name: "Projects" })).toBeNull();
    expect(window.location.pathname).toBe("/projects");
    expect(sectionState.writeExpanded).toHaveBeenCalledWith("core", "workspace", false);
  });

  it("closes search with Escape and returns focus to its action", () => {
    window.requestAnimationFrame = (callback: FrameRequestCallback): number => {
      callback(0);
      return 1;
    };
    render(
      <SidebarStyleProvider storagePrefix="test" initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}>
        <Sidebar>
          <NavSection
            section={{
              id: "workspace",
              label: "Workspace",
              defaultExpanded: true,
              actions: {
                search: { id: "search", label: "Search projects", invoke: vi.fn() },
              },
              destinations: [{
                id: "products",
                label: "Products",
                href: "/products",
                children: {
                  available: [{ id: "p1", label: "Website", href: "/projects/p1" }],
                  visible: [],
                  browseAction: { id: "browse", label: "Browse all", invoke: vi.fn() },
                  loadingLabel: "Loading",
                  emptyLabel: "Empty",
                  noMatchesLabel: "No matches",
                  searchLabel: "Search projects",
                  clearSearchLabel: "Clear search",
                },
              }],
            }}
          />
        </Sidebar>
      </SidebarStyleProvider>,
    );
    const action = screen.getByRole("button", { name: "Search projects" });
    fireEvent.click(action);
    const input = screen.getByRole("searchbox", { name: "Search projects" });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(document.activeElement).toBe(action);
  });
});
