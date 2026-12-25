// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppShell, type AppShellProps } from "./app-shell";
import type { AppPanelProfile } from "./app-panel-types";
import { DEFAULT_SIDEBAR_PREFERENCES } from "./sidebar-preferences";
import { setScreenWidth } from "./testing/screen-width";

const profile: AppPanelProfile = {
  id: "core",
  label: "Example",
  sections: [{
    id: "personal",
    label: "Personal",
    defaultExpanded: true,
    destinations: [{ id: "library", label: "Library", href: "/library" }],
  }],
};

type FrameOptions = Pick<Partial<AppShellProps>, "profile" | "panelWidth" | "fullWidthPage" | "pageTitle">;

function renderShell(options: FrameOptions = {}): void {
  render(
    <AppShell
      storagePrefix="frame"
      initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}
      activePath="/library"
      profile={profile}
      {...options}
    >
      <p>Page</p>
    </AppShell>,
  );
}

/** The value that applies to this element: its own, or the one of the nearest element around it. */
function widthAt(element: Element | null, name: string): string {
  for (let current = element; current instanceof HTMLElement; current = current.parentElement) {
    const value = current.style.getPropertyValue(name);
    if (value) {
      return value;
    }
  }
  return "";
}

const pageArea = (): HTMLElement => screen.getByText("Page").parentElement as HTMLElement;
const titles = (): (string | null)[] => screen.getAllByRole("heading", { level: 1 }).map((title) => title.textContent);

beforeEach(() => setScreenWidth(1280));
afterEach(cleanup);

describe("the frame without options", () => {
  it("has the default widths and the label of the active destination as title", () => {
    renderShell();
    expect(widthAt(pageArea(), "--sidebar-width")).toBe("16rem");
    expect(pageArea().className).toBe("mx-auto flex min-h-0 w-full max-w-[120rem] flex-1 flex-col overflow-auto");
    expect(titles()).toEqual(["Library"]);
  });

  it("has an empty title when the label of the active destination is empty", () => {
    const [section] = profile.sections;
    renderShell({
      profile: { ...profile, sections: [{ ...section, destinations: [{ id: "library", label: "", href: "/library" }] }] },
    });
    expect(titles()).toEqual([""]);
  });
});

describe("panelWidth", () => {
  it("sets the width of the full panel, not of the rail", () => {
    renderShell({ panelWidth: "20rem" });
    const link = screen.getByRole("link", { name: "Library" });
    expect(widthAt(link, "--sidebar-width")).toBe("20rem");
    expect(widthAt(link, "--sidebar-width-icon")).toBe("4.5rem");
  });

  it("leaves the sheet of a narrow screen at its width", async () => {
    setScreenWidth(390);
    renderShell({ panelWidth: "20rem" });
    await userEvent.setup().click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(widthAt(screen.getByRole("dialog"), "--sidebar-width")).toBe("18rem");
  });
});

describe("fullWidthPage", () => {
  it("removes only the limit and the centering", () => {
    renderShell({ fullWidthPage: true });
    expect(pageArea().className).toBe("flex min-h-0 w-full flex-1 flex-col overflow-auto");
  });
});

describe("pageTitle", () => {
  it("wins over the label of the active destination", () => {
    renderShell({ pageTitle: "Shelf list" });
    expect(titles()).toEqual(["Shelf list"]);
  });

  it("is ignored when empty", () => {
    renderShell({ pageTitle: "" });
    expect(titles()).toEqual(["Library"]);
  });
});
