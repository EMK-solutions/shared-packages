// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SidebarLayout } from "./sidebar-preferences";
import { AppShell } from "./app-shell";
import { setScreenWidth } from "./testing/screen-width";
import type { AppPanelProfile } from "./app-panel-types";

const profile: AppPanelProfile = {
  id: "core",
  label: "Example",
  sections: [{
    id: "personal",
    label: "Personal",
    defaultExpanded: true,
    destinations: [{ id: "inbox", label: "Inbox", href: "/inbox" }],
  }],
};

function renderShell(
  layout: SidebarLayout,
  visible = true,
  options?: { float?: boolean; hideOnItem?: boolean; edge?: boolean },
): void {
  render(
    <AppShell
      storagePrefix="test"
      initialPreferences={{
        layout,
        visible,
        floatOverPage: options?.float ?? false,
        hideOnItemSelect: options?.hideOnItem ?? false,
        edgeReveal: options?.edge ?? false,
      }}
      activePath="/"
      profile={profile}
      sidebarFooter={<button type="button">In panel</button>}
    >
      <button type="button">List item</button>
      <button type="button">Filter</button>
    </AppShell>,
  );
}

function overlay(): Element | null {
  return document.querySelector("[data-peek='true']");
}

beforeEach(() => setScreenWidth(1280));

afterEach(cleanup);

describe("sidebar display", () => {
  it("floats over the page, closes on an item or a page click, and leaves a section open", async () => {
    const user = userEvent.setup();
    renderShell("expanded", true, { float: true });
    expect(overlay()).not.toBeNull();
    expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("expanded");

    fireEvent.mouseLeave(overlay() as Element);
    expect(overlay()).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "In panel" }));
    await user.click(screen.getByRole("button", { name: "Collapse Personal" }));
    expect(overlay()).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Expand Personal" }));
    expect(overlay()).not.toBeNull();

    await user.click(screen.getByRole("link", { name: "Inbox" }));
    expect(overlay()).toBeNull();
    expect(document.querySelector("[data-layout='expanded']")).not.toBeNull();
    expect(document.querySelector("[data-panel-visible='false']")).not.toBeNull();

    const headerToggle = (): Element => {
      const button = document.querySelector("header")?.querySelector("button[aria-label='Toggle sidebar']");
      if (!button) {
        throw new Error("missing header toggle");
      }
      return button;
    };
    await user.click(headerToggle());
    expect(overlay()).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "List item" }));
    expect(overlay()).toBeNull();
  });

  it("does not hide a floating panel when a panel menu is open", async () => {
    const user = userEvent.setup();
    renderShell("expanded", true, { float: true });
    await user.click(screen.getByRole("button", { name: "Sidebar display" }));
    expect(screen.getByRole("menuitemcheckbox", { name: "Close on item click" }).getAttribute("data-disabled")).not.toBeNull();
    expect(screen.getByRole("menu")).toBeTruthy();

    const page = document.querySelector("main");
    if (!page) {
      throw new Error("missing page");
    }
    fireEvent.pointerDown(page);
    expect(overlay()).not.toBeNull();
  });

  it("hides a floating panel on Escape and keeps Expanded unchecked while hidden", async () => {
    const user = userEvent.setup();
    renderShell("expanded", true, { float: true });
    await user.keyboard("{Escape}");
    expect(overlay()).toBeNull();
    expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("expanded");

    const headerMenu = document.querySelector("header")?.querySelector("button[aria-label='Sidebar display']");
    if (!headerMenu) {
      throw new Error("missing header display menu");
    }
    await user.click(headerMenu);
    expect(screen.getByRole("menuitemradio", { name: "Expanded" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("menuitemcheckbox", { name: "Float over the page" })).toBeTruthy();
    expect(screen.getByRole("menuitemcheckbox", { name: "Left-edge button" })).toBeTruthy();
  });

  it("hides a docked panel on an item only after that option is checked", async () => {
    const user = userEvent.setup();
    renderShell("expanded");
    await user.click(screen.getByRole("link", { name: "Inbox" }));
    expect(document.querySelector("[data-panel-visible='true']")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Sidebar display" }));
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Close on item click" }));
    await user.click(screen.getByRole("link", { name: "Inbox" }));
    expect(document.querySelector("[data-panel-visible='false']")).not.toBeNull();
    expect(document.querySelector("[data-layout='expanded']")).not.toBeNull();
    expect(overlay()).toBeNull();
  });

  it("uses the icons-only border to open the full panel and return to the rail", async () => {
    const user = userEvent.setup();
    renderShell("icon");
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("false");

    await user.click(screen.getByRole("button", { name: "Panel border" }));
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("true");
    expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("icon");

    await user.click(screen.getByRole("button", { name: "Panel border" }));
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("false");
  });

  it("shows no selected layout in the menu while the panel is hidden", async () => {
    const user = userEvent.setup();
    renderShell("expanded");
    await user.click(screen.getByRole("button", { name: "Panel border" }));

    const headerMenu = document.querySelector("header")?.querySelector("button[aria-label='Sidebar display']");
    if (!headerMenu) {
      throw new Error("missing header display menu");
    }
    await user.click(headerMenu);
    for (const name of [/^Expanded$/, /Icons only/]) {
      expect(screen.getByRole("menuitemradio", { name }).getAttribute("aria-checked")).toBe("false");
    }
    await user.click(screen.getByRole("menuitemradio", { name: /^Expanded$/ }));
    expect(document.querySelector("[data-state='expanded']")).not.toBeNull();
    expect(document.querySelector("[data-layout='expanded']")).not.toBeNull();
  });

  it("returns a temporary icons expansion to the rail when a list item is clicked", async () => {
    const user = userEvent.setup();
    renderShell("icon");
    await user.click(screen.getByRole("button", { name: "Panel border" }));
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("true");

    await user.click(screen.getByRole("link", { name: "Inbox" }));
    expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("icon");
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("false");
  });

  it("hides an expanded panel from the border and restores the same layout", async () => {
    const user = userEvent.setup();
    renderShell("expanded");
    expect(document.querySelector("[data-state='expanded']")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Panel border" }));
    expect(document.querySelector("[data-state='expanded']")).toBeNull();
    expect(document.querySelector("[data-panel-visible='false']")).not.toBeNull();
    expect(document.querySelector("[data-collapsible='icon']")).toBeNull();

    const headerMenu = document.querySelector("header")?.querySelector("button[aria-label='Sidebar display']");
    const headerToggle = document.querySelector("header")?.querySelector("button[aria-label='Toggle sidebar']");
    if (!headerMenu || !headerToggle) {
      throw new Error("missing header controls");
    }
    await user.click(headerMenu);
    expect(screen.getByRole("menuitemradio", { name: "Expanded" }).getAttribute("aria-checked")).toBe("false");
    await user.keyboard("{Escape}");

    await user.click(headerToggle);
    expect(document.querySelector("[data-state='expanded']")).not.toBeNull();
    expect(document.querySelector("[data-layout='expanded']")).not.toBeNull();
  });

  it("hides and shows an expanded panel from the icon without changing the layout", async () => {
    const user = userEvent.setup();
    renderShell("expanded");
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("expanded");
    expect(document.querySelector("[data-panel-visible='false']")).not.toBeNull();
    expect(document.querySelector("[data-testid='sidebar-edge-opener']")).toBeNull();

    const headerToggle = document.querySelector("header")?.querySelector("button[aria-label='Toggle sidebar']");
    if (!headerToggle) {
      throw new Error("missing header toggle");
    }
    await user.click(headerToggle);
    expect(document.querySelector("[data-state='expanded']")).not.toBeNull();
    expect(document.querySelector("[data-layout='expanded']")).not.toBeNull();
  });

  it("uses the icons-only icon to widen the panel, ignores a section heading, and returns to the rail on a list item", async () => {
    const user = userEvent.setup();
    renderShell("icon");
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("true");
    expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("icon");

    await user.click(screen.getByRole("button", { name: "Collapse Personal" }));
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("true");

    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("false");

    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await user.click(screen.getByRole("button", { name: "Expand Personal" }));
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("true");
    await user.click(screen.getByRole("link", { name: "Inbox" }));
    expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("icon");
    expect(document.querySelector("[data-icon-expanded]")?.getAttribute("data-icon-expanded")).toBe("false");
  });

  it("opens a hidden panel from the left-edge button and does not open it on hover", async () => {
    const user = userEvent.setup();
    renderShell("expanded", false, { edge: true });
    const opener = screen.getByTestId("sidebar-edge-opener");
    // Only a device that can hover hides it until then.
    expect(opener.className.split(" ")).toEqual(expect.arrayContaining(["text-muted-foreground", "[@media(hover:hover)]:text-transparent"]));
    expect(opener.className.split(" ")).not.toContain("text-transparent");
    expect(opener.className).toContain("hover:text-muted-foreground");
    fireEvent.mouseEnter(opener);
    expect(document.querySelector("[data-panel-visible='false']")).not.toBeNull();
    expect(overlay()).toBeNull();

    await user.click(opener);
    expect(document.querySelector("[data-panel-visible='true']")).not.toBeNull();
    expect(document.querySelector("[data-layout='expanded']")).not.toBeNull();
    expect(screen.queryByTestId("sidebar-edge-opener")).toBeNull();
  });

  it("draws rail icons larger than the panel menu icon", () => {
    renderShell("icon");
    const destination = screen.getByRole("link", { name: "Inbox" });
    expect(destination.className).toContain("[&>svg]:size-6!");
    const menuIcon = screen.getByRole("button", { name: "Toggle sidebar" });
    expect(menuIcon.className).not.toContain("[&>svg]:size-6!");
  });
});
