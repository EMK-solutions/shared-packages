// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppShell } from "./app-shell";
import type { AppPanelProfile } from "./app-panel-types";
import type { AppPanelLinkProps } from "./panel-host";
import { DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "./sidebar-preferences";
import { setScreenWidth } from "./testing/screen-width";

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

/** A router changes the page without a reload. */
function RouterLink({ onClick, ...props }: AppPanelLinkProps): React.JSX.Element {
  return (
    <a
      {...props}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
    />
  );
}

function shell(activePath: string, preferences: Partial<SidebarPreferences> = {}): React.JSX.Element {
  return (
    <AppShell
      storagePrefix="narrow"
      initialPreferences={{ ...DEFAULT_SIDEBAR_PREFERENCES, ...preferences }}
      Link={RouterLink}
      profile={profile}
      activePath={activePath}
    >
      <button type="button">In page</button>
    </AppShell>
  );
}

const headerToggle = (): HTMLElement => screen.getByRole("button", { name: "Toggle sidebar" });

beforeEach(() => {
  setScreenWidth(390);
  document.cookie = "narrow_sidebar_visible=; path=/; max-age=0";
});
afterEach(cleanup);

describe("the sheet of a narrow screen", () => {
  it.each([{ hideOnItemSelect: true }, { floatOverPage: true }, {}])(
    "closes on a destination, returns the focus, and leaves the stored layout alone with %o",
    async (preferences) => {
      const user = userEvent.setup();
      render(shell("/", preferences));
      await user.click(headerToggle());
      expect(screen.getByRole("dialog")).toBeTruthy();

      await user.click(screen.getByRole("link", { name: "Inbox" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await waitFor(() => expect(document.activeElement).toBe(headerToggle()));
      expect(document.cookie).not.toContain("narrow_sidebar_visible");
    },
  );

  it("closes when the path changes in another way", async () => {
    const { rerender } = render(shell("/"));
    await userEvent.setup().click(headerToggle());
    rerender(shell("/"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    rerender(shell("/projects"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("returns the focus after Escape", async () => {
    const user = userEvent.setup();
    render(shell("/"));
    await user.click(headerToggle());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(headerToggle()));
  });
});

it("a click in the page or Escape does not hide the stored floating panel", async () => {
  const user = userEvent.setup();
  render(shell("/", { floatOverPage: true }));
  await user.click(screen.getByRole("button", { name: "In page" }));
  await user.keyboard("{Escape}");
  expect(document.cookie).not.toContain("narrow_sidebar_visible");
});

it("the first HTML has the header toggle, which only a narrow screen shows", () => {
  const page = document.createElement("div");
  page.innerHTML = renderToString(shell("/"));
  const toggle = page.querySelector("header button[aria-label='Toggle sidebar']");
  expect(toggle?.closest(".md\\:hidden")).not.toBeNull();
});
