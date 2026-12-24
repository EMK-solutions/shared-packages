// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppShell } from "./app-shell";
import { DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "./sidebar-preferences";
import { setScreenWidth } from "./testing/screen-width";

function renderShell(preferences: Partial<SidebarPreferences> = {}): void {
  render(
    <AppShell
      storagePrefix="test"
      initialPreferences={{ ...DEFAULT_SIDEBAR_PREFERENCES, ...preferences }}
      profile={{ id: "core", label: "Example", sections: [] }}
      activePath="/"
      sidebarFooter={<button type="button">In panel</button>}
    >
      <button type="button">In page</button>
    </AppShell>,
  );
}

const panelIsInert = (): boolean => document.querySelector("[data-panel-visible]")?.hasAttribute("inert") ?? false;

beforeEach(() => setScreenWidth(1280));
afterEach(cleanup);

describe("a hidden panel", () => {
  it("cannot be reached until the left-edge button opens it", async () => {
    renderShell({ visible: false, edgeReveal: true });
    expect(panelIsInert()).toBe(true);
    await userEvent.setup().click(screen.getByRole("button", { name: "Open the panel" }));
    expect(panelIsInert()).toBe(false);
  });

  it.each(["Toggle sidebar", "Panel border"])("gives the focus to the header toggle after %s", async (name) => {
    renderShell();
    await userEvent.setup().click(screen.getByRole("button", { name }));
    expect(panelIsInert()).toBe(true);
    expect(document.activeElement).toBe(document.querySelector("header button[aria-label='Toggle sidebar']"));
  });

  it("leaves the focus alone when it was in the page", () => {
    renderShell();
    const button = screen.getByRole("button", { name: "In page" });
    button.focus();
    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(panelIsInert()).toBe(true);
    expect(document.activeElement).toBe(button);
  });
});

it("a wide screen has one toggle for assistive technology", () => {
  renderShell();
  expect(screen.getAllByRole("button", { name: "Toggle sidebar" })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Sidebar display" })).toHaveLength(1);
});
