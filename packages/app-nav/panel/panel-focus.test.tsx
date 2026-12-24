// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./app-shell";
import type { AppPanelProfile } from "./app-panel-types";
import type { AppPanelLinkProps } from "./panel-host";
import { DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "./sidebar-preferences";
import { setScreenWidth } from "./testing/screen-width";

const nothing = (): void => undefined;

const profile: AppPanelProfile = {
  id: "core",
  label: "Example",
  sections: [{
    id: "work",
    label: "Work",
    defaultExpanded: true,
    actions: { search: { id: "search", label: "Search projects", invoke: nothing } },
    destinations: [{
      id: "projects",
      label: "Projects",
      href: "/projects",
      children: {
        available: [],
        visible: [],
        browseAction: { id: "browse", label: "Browse all", invoke: nothing },
        loadingLabel: "Loading",
        emptyLabel: "Empty",
        noMatchesLabel: "No match",
        searchLabel: "Find a project",
        clearSearchLabel: "Clear",
      },
    }],
  }],
};

function renderShell(preferences: Partial<SidebarPreferences> = {}): void {
  render(
    <AppShell
      storagePrefix="test"
      initialPreferences={{ ...DEFAULT_SIDEBAR_PREFERENCES, ...preferences }}
      profile={profile}
      activePath="/"
      sidebarFooter={<button type="button">In panel</button>}
    >
      <button type="button">In page</button>
    </AppShell>,
  );
}

const panel = (): Element | null => document.querySelector("[data-panel-visible]");
const panelIsInert = (): boolean => panel()?.hasAttribute("inert") ?? false;
const headerToggle = (): Element | null => document.querySelector("header button[aria-label='Toggle sidebar']");
const panelToggle = (): Element | null => panel()?.querySelector("button[aria-label='Toggle sidebar']") ?? null;

beforeEach(() => setScreenWidth(1280));
afterEach(cleanup);

describe("a hidden panel", () => {
  it("cannot be reached until the left-edge button opens it, which gives the focus to its toggle", async () => {
    renderShell({ visible: false, edgeReveal: true });
    expect(panelIsInert()).toBe(true);
    await userEvent.setup().click(screen.getByRole("button", { name: "Open the panel" }));
    expect(panelIsInert()).toBe(false);
    expect(document.activeElement).toBe(panelToggle());
  });

  it.each(["Toggle sidebar", "Panel border"])("gives the focus to the header toggle after %s", async (name) => {
    renderShell();
    await userEvent.setup().click(screen.getByRole("button", { name }));
    expect(panelIsInert()).toBe(true);
    expect(document.activeElement).toBe(headerToggle());
  });

  it("leaves the focus alone when it was in the page", () => {
    renderShell();
    const button = screen.getByRole("button", { name: "In page" });
    button.focus();
    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(panelIsInert()).toBe(true);
    expect(document.activeElement).toBe(button);
    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(panelIsInert()).toBe(false);
    expect(document.activeElement).toBe(button);
  });
});

describe("the header toggle", () => {
  it("gives the focus to the toggle in the panel when it shows the panel, and gets it back", async () => {
    const user = userEvent.setup();
    renderShell({ visible: false });
    (headerToggle() as HTMLElement).focus();
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(panelToggle());
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(headerToggle());
  });

  it("goes away together with its open display menu, also when that shows the panel", async () => {
    const user = userEvent.setup();
    renderShell({ visible: false });
    const before = headerToggle();
    const menuButton = document.querySelector("header button[aria-label='Sidebar display']");
    await user.click(menuButton as Element);
    await user.click(screen.getByRole("menuitemradio", { name: "Expanded" }));
    expect(before?.isConnected).toBe(false);
    expect(screen.queryByRole("menu")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(panelToggle()));
  });
});

describe("a page that focuses a field when it opens", () => {
  function Field(): React.JSX.Element {
    const ref = useRef<HTMLInputElement>(null);
    useEffect(() => ref.current?.focus(), []);
    return <input ref={ref} aria-label="Name" />;
  }

  /** Its link changes the page in the same click, without a reload. */
  function App({ preferences }: { preferences: Partial<SidebarPreferences> }): React.JSX.Element {
    const [path, setPath] = useState("/");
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
        storagePrefix="test"
        initialPreferences={{ ...DEFAULT_SIDEBAR_PREFERENCES, ...preferences }}
        Link={Link}
        profile={profile}
        activePath={path}
      >
        {path === "/projects" ? <Field /> : null}
      </AppShell>
    );
  }

  /** Radix returns the focus of a closed sheet in a timer. */
  const afterTimers = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 50));

  it("keeps the focus there on a phone", async () => {
    setScreenWidth(390);
    const user = userEvent.setup();
    render(<App preferences={{}} />);
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await user.click(screen.getByRole("link", { name: "Projects" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await afterTimers();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Name" }));
  });

  it("keeps the focus there on a wide screen that closes the panel on an item", async () => {
    render(<App preferences={{ hideOnItemSelect: true }} />);
    await userEvent.setup().click(screen.getByRole("link", { name: "Projects" }));
    expect(panelIsInert()).toBe(true);
    await afterTimers();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Name" }));
  });
});

describe("Escape in a floating panel", () => {
  it("closes the section search first, and the panel on the next press", async () => {
    const user = userEvent.setup();
    renderShell({ floatOverPage: true });
    await user.click(screen.getByRole("button", { name: "Search projects" }));
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(panelIsInert()).toBe(false);
    await user.keyboard("{Escape}");
    expect(panelIsInert()).toBe(true);
  });

  it("closes the panel on the first press when only a tooltip is open", async () => {
    globalThis.ResizeObserver ??= vi.fn(function () {
      return { observe: nothing, unobserve: nothing, disconnect: nothing };
    }) as unknown as typeof ResizeObserver;
    const user = userEvent.setup();
    renderShell({ floatOverPage: true });
    (panelToggle() as HTMLElement).focus();
    while (document.activeElement?.textContent !== "Projects") await user.tab();
    expect(screen.getByRole("tooltip")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(panelIsInert()).toBe(true);
  });
});
