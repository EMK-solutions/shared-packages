// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./app-shell";
import type { AppPanelProfile } from "./app-panel-types";
import { PageHeaderActions, PageHeaderTitle } from "./page-header-slot";
import { DEFAULT_SIDEBAR_PREFERENCES } from "./sidebar-preferences";

const profile: AppPanelProfile = {
  id: "core",
  label: "Workflow",
  sections: [{
    id: "personal",
    label: "Personal",
    defaultExpanded: true,
    destinations: [{ id: "inbox", label: "Inbox", href: "/inbox" }],
  }],
};

function shell(children: ReactNode, activePath = "/inbox"): React.JSX.Element {
  return (
    <AppShell
      storagePrefix="test"
      initialPreferences={{
        layout: "expanded",
        visible: true,
        floatOverPage: false,
        hideOnItemSelect: false,
        edgeReveal: false,
      }}
      activePath={activePath}
      profile={profile}
    >
      {children}
    </AppShell>
  );
}

function TitledPage({ name }: { name: string }): React.JSX.Element {
  return (
    <PageHeaderTitle>
      <h1>{name}</h1>
    </PageHeaderTitle>
  );
}

function header(): HTMLElement {
  const element = document.querySelector("header");
  if (!element) {
    throw new Error("missing header");
  }
  return element;
}

function headings(): (string | null)[] {
  return screen.queryAllByRole("heading", { level: 1 }).map((heading) => heading.textContent);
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

describe("page header slot", () => {
  it("shows the label of the active destination while no page sets a title", () => {
    render(shell(<p>Page</p>));
    expect(headings()).toEqual(["Inbox"]);
  });

  it("shows the label of the profile on a path that no destination has", () => {
    render(shell(<p>Page</p>, "/elsewhere"));
    expect(headings()).toEqual(["Workflow"]);
  });

  it("puts the title of a page into the header in place of the default one", () => {
    render(shell(<TitledPage name="Website" />));
    expect(headings()).toEqual(["Website"]);
    expect(within(header()).getByRole("heading", { level: 1 }).textContent).toBe("Website");
  });

  it("wins over the page title that the app gives to the shell", () => {
    render(
      <AppShell storagePrefix="test" initialPreferences={DEFAULT_SIDEBAR_PREFERENCES} activePath="/inbox" profile={profile} pageTitle="From the app">
        <TitledPage name="Website" />
      </AppShell>,
    );
    expect(headings()).toEqual(["Website"]);
  });

  it("brings the default title back when the page title goes away", () => {
    const view = render(shell(<TitledPage name="Website" />));
    view.rerender(shell(<p>Page</p>));
    expect(headings()).toEqual(["Inbox"]);
  });

  it("shows only the new title when one titled page gives way to another", () => {
    const view = render(shell(<TitledPage key="website" name="Website" />));
    const observer = new MutationObserver(() => {});
    observer.observe(header(), { childList: true, subtree: true });

    view.rerender(shell(<TitledPage key="shop" name="Shop" />));
    const added = observer.takeRecords().flatMap((record) => Array.from(record.addedNodes, (node) => node.textContent));
    observer.disconnect();

    expect(headings()).toEqual(["Shop"]);
    expect(added).not.toContain("Inbox");
  });

  it("follows a title that changes its text", () => {
    const view = render(shell(<TitledPage name="Website" />));
    view.rerender(shell(<TitledPage name="Shop" />));
    expect(headings()).toEqual(["Shop"]);
  });

  it("places the title before the actions", () => {
    render(shell(
      <>
        <PageHeaderActions>
          <button type="button">New</button>
        </PageHeaderActions>
        <TitledPage name="Website" />
      </>,
    ));
    const title = within(header()).getByRole("heading", { level: 1 });
    const action = within(header()).getByRole("button", { name: "New" });
    expect(title.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the panel button and the page title in the header on a phone", () => {
    const width = window.innerWidth;
    window.innerWidth = 380;
    try {
      render(shell(<TitledPage name="Website" />));
      expect(within(header()).getByRole("button", { name: "Toggle sidebar" })).toBeTruthy();
      expect(within(header()).getByRole("heading", { level: 1 }).textContent).toBe("Website");
    } finally {
      window.innerWidth = width;
    }
  });

  it("renders the title and the actions in place without a shell", () => {
    render(
      <main>
        <TitledPage name="Website" />
        <PageHeaderActions>
          <button type="button">New</button>
        </PageHeaderActions>
      </main>,
    );
    const page = screen.getByRole("main");
    expect(within(page).getByRole("heading", { level: 1 }).textContent).toBe("Website");
    expect(within(page).getByRole("button", { name: "New" })).toBeTruthy();
  });
});
