// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "../ui/sidebar";
import { NavItem } from "./nav-item";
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

function renderItem(active: boolean, disabled = false): void {
  render(
    <SidebarStyleProvider storagePrefix="test" initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}>
      <Sidebar>
        <NavItem
          active={active}
          destination={{
            id: "products",
            href: "/products",
            label: "Produkte",
            disabled,
            disabledLabel: "Später verfügbar",
          }}
        />
      </Sidebar>
    </SidebarStyleProvider>,
  );
}

describe("NavItem", () => {
  it("draws the icon of its trailing action and invokes it", () => {
    const invoke = vi.fn();
    render(
      <SidebarStyleProvider storagePrefix="test" initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}>
        <Sidebar>
          <NavItem
            active={false}
            destination={{
              id: "website",
              href: "/website",
              label: "Website",
              trailingAction: {
                id: "archive",
                label: "Archive Website",
                invoke,
                icon: (props) => <svg {...props} data-testid="archive-icon" />,
              },
            }}
          />
        </Sidebar>
      </SidebarStyleProvider>,
    );
    const action = screen.getByRole("button", { name: "Archive Website" });
    expect(action.contains(screen.getByTestId("archive-icon"))).toBe(true);
    fireEvent.click(action);
    expect(invoke).toHaveBeenCalledOnce();
  });

  it("renders the supplied translated label and current-page state", () => {
    renderItem(true);
    expect(screen.getByRole("link", { name: "Produkte" }).getAttribute("aria-current")).toBe("page");
  });

  it("renders a disabled destination without a link", () => {
    renderItem(false, true);
    expect((screen.getByRole("button", { name: "Produkte" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
