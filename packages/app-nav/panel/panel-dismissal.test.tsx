// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@emk/ui-kit/ui/dropdown-menu";
import { AppShell } from "./app-shell";
import { DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "./sidebar-preferences";

function renderShell(preferences: Partial<SidebarPreferences> = {}): void {
  render(
    <AppShell
      storagePrefix="test"
      initialPreferences={{ ...DEFAULT_SIDEBAR_PREFERENCES, ...preferences }}
      activePath="/"
      profile={{ id: "core", label: "Example", homeHref: "/", sections: [] }}
    >
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger>Page menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Page action</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ul role="menu" aria-label="Always there" />
      <button type="button">Page button</button>
    </AppShell>,
  );
}

function panelVisible(): string | null | undefined {
  return document.querySelector("[data-panel-visible]")?.getAttribute("data-panel-visible");
}

function setWidth(width: number): void {
  window.innerWidth = width;
}

beforeEach(() => {
  setWidth(1280);
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

afterEach(cleanup);

describe("a floating panel and the menus of the page", () => {
  it("stays when a click only closes a page menu, and hides on the next click", async () => {
    const user = userEvent.setup();
    renderShell({ floatOverPage: true });
    // The keyboard opens the menu, because a click in the page already hides the panel.
    screen.getByRole("button", { name: "Page menu" }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Page action" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Page button" }));
    expect(screen.queryByRole("menuitem", { name: "Page action" })).toBeNull();
    expect(panelVisible()).toBe("true");

    await user.click(screen.getByRole("button", { name: "Page button" }));
    expect(panelVisible()).toBe("false");
  });

  it("hides on a key press after a pointer down that closed a menu and had no click", async () => {
    const user = userEvent.setup();
    renderShell({ floatOverPage: true });
    const button = screen.getByRole("button", { name: "Page button" });
    screen.getByRole("button", { name: "Page menu" }).focus();
    await user.keyboard("{ArrowDown}");
    fireEvent.pointerDown(button);
    expect(panelVisible()).toBe("true");
    await waitFor(() => expect(screen.queryByRole("menuitem", { name: "Page action" })).toBeNull());

    button.focus();
    await user.keyboard("{Enter}");
    expect(panelVisible()).toBe("false");
  });

  it("stays when a page menu item is chosen", async () => {
    const user = userEvent.setup();
    renderShell({ floatOverPage: true });
    screen.getByRole("button", { name: "Page menu" }).focus();
    await user.keyboard("{ArrowDown}");
    await user.click(screen.getByRole("menuitem", { name: "Page action" }));
    expect(panelVisible()).toBe("true");
  });

  it("stays when Escape closes a page menu, and hides on the next Escape", async () => {
    const user = userEvent.setup();
    renderShell({ floatOverPage: true });
    screen.getByRole("button", { name: "Page menu" }).focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menuitem", { name: "Page action" })).toBeNull();
    expect(panelVisible()).toBe("true");

    await user.keyboard("{Escape}");
    expect(panelVisible()).toBe("false");
  });
});

describe("the keyboard shortcut", () => {
  it("hides and shows the panel", () => {
    renderShell();
    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(panelVisible()).toBe("false");
    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(panelVisible()).toBe("true");
    expect(document.querySelector("[data-state='expanded']")).not.toBeNull();
  });

  it("opens the sheet on a narrow screen and leaves the stored layout alone", () => {
    setWidth(390);
    renderShell();
    document.cookie = "test_sidebar_visible=; path=/; max-age=0";
    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(document.cookie).not.toContain("test_sidebar_visible");
  });
});
