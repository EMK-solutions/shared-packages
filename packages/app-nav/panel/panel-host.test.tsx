// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { AppShell } from "./app-shell";
import { setScreenWidth } from "./testing/screen-width";
import type { AppPanelProfile } from "./app-panel-types";
import type { AppPanelLinkProps } from "./panel-host";
import { DEFAULT_SIDEBAR_PREFERENCES } from "./sidebar-preferences";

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

function RouterLink({ href, ...props }: AppPanelLinkProps): React.JSX.Element {
  return <a data-router="yes" href={`/fr${href}`} {...props} />;
}

beforeEach(() => setScreenWidth(1280));

afterEach(cleanup);

it("uses the link and the texts of the app, and English for a text that is missing", () => {
  render(
    <AppShell
      Link={RouterLink}
      texts={{ toggle: "Afficher le panneau", border: "Bord du panneau", navigation: "Navigation principale" }}
      storagePrefix="test"
      initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}
      profile={profile}
      activePath="/inbox"
    >
      Page
    </AppShell>,
  );
  const navigation = screen.getByRole("navigation", { name: "Navigation principale" });
  const link = screen.getByRole("link", { name: "Inbox" });
  expect(navigation.contains(link)).toBe(true);
  expect(link.getAttribute("href")).toBe("/fr/inbox");
  expect(link.getAttribute("data-router")).toBe("yes");
  expect(link.getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Inbox");
  expect(screen.getByRole("button", { name: "Afficher le panneau" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Bord du panneau" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Sidebar display" })).toBeTruthy();
});

it("works without a router and without texts", () => {
  render(
    <AppShell storagePrefix="test" initialPreferences={DEFAULT_SIDEBAR_PREFERENCES} profile={profile} activePath="/other">
      Page
    </AppShell>,
  );
  expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Inbox" }).getAttribute("href")).toBe("/inbox");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Example");
  expect(screen.getByRole("button", { name: "Toggle sidebar" })).toBeTruthy();
});
