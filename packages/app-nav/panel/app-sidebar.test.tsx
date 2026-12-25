// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppSidebar } from "./app-sidebar";
import type { AppPanelBrand, AppPanelProfile } from "./app-panel-types";
import { PanelHostProvider, type AppPanelLink, type AppPanelLinkProps } from "./panel-host";
import { DEFAULT_SIDEBAR_PREFERENCES } from "./sidebar-preferences";
import { SidebarStyleProvider } from "./use-sidebar-style";

const profile: AppPanelProfile = {
  id: "core",
  label: "Example",
  selector: {
    label: "Product",
    options: [
      {
        profileId: "core",
        label: "Example",
        selectAction: { id: "select-core", label: "Open Example", invoke: () => undefined },
      },
    ],
  },
  sections: [{ id: "personal", label: "Personal", destinations: [] }],
};

function renderSidebar(panelProfile: AppPanelProfile): void {
  render(
    <SidebarStyleProvider storagePrefix="test" initialPreferences={{ ...DEFAULT_SIDEBAR_PREFERENCES, layout: "icon" }}>
      <AppSidebar brand={{ label: "Example app", href: "/start", title: "Public site" }} activePath="/" profile={panelProfile} />
    </SidebarStyleProvider>,
  );
}

function AppLink({ href, ...props }: AppPanelLinkProps): React.JSX.Element {
  return <a data-app-link="true" href={href} {...props} />;
}

function renderBrand(options: Pick<AppPanelBrand, "inApp">, Link?: AppPanelLink): HTMLElement {
  render(
    <PanelHostProvider Link={Link}>
      <SidebarStyleProvider storagePrefix="test" initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}>
        <AppSidebar
          brand={{ label: "Example app", href: "/start", title: "Start page", ...options }}
          activePath="/"
          profile={{ ...profile, selector: undefined }}
        />
      </SidebarStyleProvider>
    </PanelHostProvider>,
  );
  return screen.getByRole("link", { name: "Example app" });
}

function collapsedStyle(): string | null {
  return document.querySelector("[data-collapsible]")?.getAttribute("data-collapsible") ?? null;
}

beforeEach(() => {
  window.innerWidth = 1280;
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

afterEach(cleanup);

describe("AppSidebar icons-only header", () => {
  it("keeps the mode chevron and can switch to expanded without clearing the choice", async () => {
    const user = userEvent.setup();
    renderSidebar({ ...profile, selector: undefined });

    const modeButton = screen.getByRole("button", { name: "Sidebar display" });
    expect(modeButton.className.includes("group-data-[collapsible=icon]:hidden")).toBe(false);
    expect(collapsedStyle()).toBe("icon");

    await user.click(modeButton);
    expect(screen.getByRole("menuitemcheckbox", { name: "Float over the page" })).toBeTruthy();
    expect(screen.getByRole("menuitemcheckbox", { name: "Left-edge button" })).toBeTruthy();
    expect(screen.getByRole("menuitemcheckbox", { name: "Close on item click" })).toBeTruthy();
    await user.click(screen.getByRole("menuitemradio", { name: "Expanded" }));

    expect(document.querySelector("[data-state='expanded']")).not.toBeNull();
    expect(document.querySelector("[data-layout='expanded']")).not.toBeNull();
  });

  it("keeps the panel icon in the header and the product selector as the first content row", () => {
    renderSidebar(profile);

    const header = document.querySelector("[data-sidebar='header']");
    const content = document.querySelector("[data-sidebar='content']");
    const selector = screen.getByLabelText("Product");
    const toggle = screen.getByRole("button", { name: "Toggle sidebar" });

    expect(header?.contains(toggle)).toBe(true);
    expect(header?.contains(selector)).toBe(false);
    expect(content?.contains(selector)).toBe(true);
    expect(content?.firstElementChild?.contains(selector)).toBe(true);
    expect(selector.parentElement?.className).toContain("group-data-[collapsible=icon]:hidden");
    expect(screen.getByRole("button", { name: "Sidebar display" })).toBeTruthy();
  });

  it("shows the name of the app only when the profile has no selector", () => {
    renderSidebar(profile);
    expect(screen.queryByRole("link", { name: "Example app" })).toBeNull();
    cleanup();

    renderSidebar({ ...profile, selector: undefined });
    const brand = screen.getByRole("link", { name: "Example app" });
    expect(brand.getAttribute("href")).toBe("/start");
    expect(brand.getAttribute("title")).toBe("Public site");
  });
});

describe("AppSidebar brand", () => {
  it("is the link of the app with inApp", () => {
    const brand = renderBrand({ inApp: true }, AppLink);
    expect(brand.getAttribute("data-app-link")).toBe("true");
    expect(brand.getAttribute("href")).toBe("/start");
    expect(brand.getAttribute("title")).toBe("Start page");
  });

  it("is a plain anchor without inApp, also when the app has a link", () => {
    const brand = renderBrand({}, AppLink);
    expect(brand.hasAttribute("data-app-link")).toBe(false);
    expect(brand.getAttribute("href")).toBe("/start");
  });

  it("is a plain anchor with inApp when the app has no link", () => {
    const brand = renderBrand({ inApp: true });
    expect(brand.tagName).toBe("A");
    expect(brand.hasAttribute("data-app-link")).toBe(false);
    expect(brand.getAttribute("href")).toBe("/start");
  });
});
