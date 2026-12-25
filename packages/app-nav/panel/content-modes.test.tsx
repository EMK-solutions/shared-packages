// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./app-shell";
import type { AppPanelProfile } from "./app-panel-types";
import type { AppPanelLinkProps } from "./panel-host";
import { DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "./sidebar-preferences";
import { setScreenWidth } from "./testing/screen-width";
import { useAppPanelItemSelect } from "./use-app-panel-item-select";

type Writer = (preferences: SidebarPreferences) => void;

const nothing = (): void => undefined;

function ShelfList(): React.JSX.Element {
  const selectItem = useAppPanelItemSelect();
  return (
    <>
      <button type="button">Unfold a shelf</button>
      <button type="button" onClick={selectItem}>Choose a shelf</button>
      <input aria-label="Filter" />
    </>
  );
}

const profile: AppPanelProfile = {
  id: "core",
  label: "Example",
  sections: [{
    id: "personal",
    label: "Personal",
    defaultExpanded: true,
    destinations: [
      { id: "library", label: "Library", href: "/library", content: { body: <ShelfList /> } },
      { id: "reports", label: "Reports", href: "/reports" },
    ],
  }],
};

/** Its link changes the page in the same click, without a reload. */
function App({ preferences, path: firstPath, writePreferences }: {
  preferences: Partial<SidebarPreferences>;
  path: string;
  writePreferences: Writer;
}): React.JSX.Element {
  const [path, setPath] = useState(firstPath);
  const [Link] = useState(() => function RouterLink({ onClick, href, ...props }: AppPanelLinkProps): React.JSX.Element {
    return (
      <a
        {...props}
        href={href}
        onClick={(event) => {
          event.preventDefault();
          onClick?.(event);
          setPath(href);
        }}
      />
    );
  });
  return (
    <AppShell
      storagePrefix="modes"
      initialPreferences={{ ...DEFAULT_SIDEBAR_PREFERENCES, ...preferences }}
      writePreferences={writePreferences}
      Link={Link}
      profile={profile}
      activePath={path}
    >
      <p>Page</p>
    </AppShell>
  );
}

function renderApp(preferences: Partial<SidebarPreferences> = {}, path = "/"): { user: UserEvent; write: Writer } {
  const write = vi.fn<Writer>();
  render(<App preferences={preferences} path={path} writePreferences={write} />);
  return { user: userEvent.setup(), write };
}

const panelData = (name: string): string | null | undefined =>
  document.querySelector("[data-panel-visible]")?.getAttribute(`data-${name}`);
const link = (name: string): HTMLElement => screen.getByRole("link", { name });
const button = (name: string): HTMLElement => screen.getByRole("button", { name });

beforeEach(() => {
  setScreenWidth(1280);
  // For the tooltips of the rail.
  vi.stubGlobal("ResizeObserver", vi.fn(function () {
    return { observe: nothing, unobserve: nothing, disconnect: nothing };
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("icons only", () => {
  it("widens for now on a destination with content, and shows the content", async () => {
    const { user, write } = renderApp({ layout: "icon" });
    expect(panelData("icon-expanded")).toBe("false");
    await user.click(link("Library"));
    expect(panelData("icon-expanded")).toBe("true");
    expect(panelData("layout")).toBe("icon");
    expect(button("Unfold a shelf")).toBeTruthy();
    expect(document.activeElement).toBe(link("Library"));
    expect(write).not.toHaveBeenCalled();
  });

  it("stays wide on a destination with content, and returns to the rail on one without", async () => {
    const { user } = renderApp({ layout: "icon" });
    await user.click(button("Panel border"));
    await user.click(link("Library"));
    expect(panelData("icon-expanded")).toBe("true");
    await user.click(link("Reports"));
    expect(panelData("icon-expanded")).toBe("false");
    expect(panelData("panel-visible")).toBe("true");
  });

  it("returns to the rail when the content chooses an item, and not on another click there", async () => {
    const { user } = renderApp({ layout: "icon" });
    await user.click(link("Library"));
    await user.click(button("Unfold a shelf"));
    expect(panelData("icon-expanded")).toBe("true");
    await user.click(button("Choose a shelf"));
    expect(panelData("icon-expanded")).toBe("false");
    expect(panelData("panel-visible")).toBe("true");
  });

  it("hides with Close on item click", async () => {
    const { user } = renderApp({ layout: "icon", hideOnItemSelect: true });
    await user.click(link("Library"));
    expect(panelData("panel-visible")).toBe("false");
    expect(panelData("icon-expanded")).toBe("false");
  });
});

describe("a panel that hides on an item", () => {
  it("floating: stays on the toggle and on clicks in the content, and hides on the destination", async () => {
    const { user } = renderApp({ floatOverPage: true });
    await user.click(button("Expand Library"));
    await user.click(button("Unfold a shelf"));
    await user.pointer({ keys: "[MouseRight]", target: button("Unfold a shelf") });
    fireEvent.contextMenu(button("Unfold a shelf"));
    expect(panelData("panel-visible")).toBe("true");
    await user.click(link("Library"));
    expect(panelData("panel-visible")).toBe("false");
  });

  it("docked: hides only when the content chooses an item", async () => {
    const { user } = renderApp({ hideOnItemSelect: true }, "/library");
    await user.click(button("Unfold a shelf"));
    expect(panelData("panel-visible")).toBe("true");
    await user.click(button("Choose a shelf"));
    expect(panelData("panel-visible")).toBe("false");
  });
});

it("the sheet of a narrow screen closes only when the content chooses an item", async () => {
  setScreenWidth(390);
  const { user, write } = renderApp();
  await user.click(button("Toggle sidebar"));
  await user.click(button("Expand Library"));
  await user.click(button("Unfold a shelf"));
  expect(screen.getByRole("dialog")).toBeTruthy();
  await user.click(button("Choose a shelf"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(write).not.toHaveBeenCalled();
});

it("the content keeps its own state from wide to the rail and back", async () => {
  const { user } = renderApp({ layout: "icon" }, "/library");
  await user.click(button("Panel border"));
  await user.type(screen.getByRole("textbox", { name: "Filter" }), "atlas");
  await user.click(button("Panel border"));
  expect(panelData("icon-expanded")).toBe("false");
  await user.click(button("Panel border"));
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Filter" }).value).toBe("atlas");
});

it("useAppPanelItemSelect throws outside of AppShell", () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(nothing);
  expect(() => render(<ShelfList />)).toThrow("must be used within");
  consoleError.mockRestore();
});
