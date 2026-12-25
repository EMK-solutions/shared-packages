// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./app-shell";
import type { AppPanelProfile } from "./app-panel-types";
import { DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "./sidebar-preferences";
import { setScreenWidth } from "./testing/screen-width";
import { useSidebarStyle } from "./use-sidebar-style";

type Writer = (preferences: SidebarPreferences) => void;

const PREFIX = "stored";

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

/** Makes two changes before the panel renders again. */
function TwoChanges(): React.JSX.Element {
  const { setEdgeReveal, hide } = useSidebarStyle();
  return (
    <button
      type="button"
      onClick={() => {
        setEdgeReveal(true);
        hide();
      }}
    >
      Two changes
    </button>
  );
}

function shell(writePreferences?: Writer, preferences: Partial<SidebarPreferences> = {}): React.JSX.Element {
  return (
    <AppShell
      storagePrefix={PREFIX}
      initialPreferences={{ ...DEFAULT_SIDEBAR_PREFERENCES, ...preferences }}
      writePreferences={writePreferences}
      activePath="/"
      profile={profile}
    >
      <TwoChanges />
    </AppShell>
  );
}

function storedCookies(): string[] {
  return document.cookie.split("; ").filter((cookie) => cookie.startsWith(PREFIX)).sort();
}

const clickBorder = (user: UserEvent): Promise<void> => user.click(screen.getByRole("button", { name: "Panel border" }));

async function pick(user: UserEvent, role: "menuitemradio" | "menuitemcheckbox", name: string): Promise<void> {
  await user.click(screen.getByRole("button", { name: "Sidebar display" }));
  await user.click(screen.getByRole(role, { name }));
}

beforeEach(() => setScreenWidth(1280));

afterEach(() => {
  cleanup();
  for (const cookie of storedCookies()) {
    document.cookie = `${cookie.split("=")[0]}=; path=/; max-age=0`;
  }
});

describe("the stored layout", () => {
  it("is in the cookies of the change without a writer", async () => {
    const user = userEvent.setup();
    render(shell());
    expect(storedCookies()).toEqual([]);
    await clickBorder(user);
    expect(storedCookies()).toEqual([`${PREFIX}_sidebar_layout=expanded`, `${PREFIX}_sidebar_visible=false`]);
  });

  it.each<[string, (user: UserEvent) => Promise<void>, Partial<SidebarPreferences>]>([
    ["hiding with the border", clickBorder, { visible: false }],
    ["Icons only", (user) => pick(user, "menuitemradio", "Icons only"), { layout: "icon" }],
    ["Close on item click", (user) => pick(user, "menuitemcheckbox", "Close on item click"), { hideOnItemSelect: true }],
    ["Float over the page", (user) => pick(user, "menuitemcheckbox", "Float over the page"), { floatOverPage: true }],
    ["Left-edge button", (user) => pick(user, "menuitemcheckbox", "Left-edge button"), { edgeReveal: true }],
  ])("goes to the writer with all values, and to no cookie: %s", async (_name, change, changed) => {
    const user = userEvent.setup();
    const write = vi.fn<Writer>();
    render(shell(write));
    await change(user);
    expect(write).toHaveBeenLastCalledWith({ ...DEFAULT_SIDEBAR_PREFERENCES, ...changed });
    expect(storedCookies()).toEqual([]);
  });

  it("keeps an earlier change in the next call", async () => {
    const user = userEvent.setup();
    const write = vi.fn<Writer>();
    render(shell(write));
    await pick(user, "menuitemcheckbox", "Close on item click");
    await clickBorder(user);
    expect(write).toHaveBeenLastCalledWith({ ...DEFAULT_SIDEBAR_PREFERENCES, hideOnItemSelect: true, visible: false });
  });

  it("keeps the first of two changes before one render", async () => {
    const user = userEvent.setup();
    const write = vi.fn<Writer>();
    render(shell(write));
    await user.click(screen.getByRole("button", { name: "Two changes" }));
    expect(write).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenLastCalledWith({ ...DEFAULT_SIDEBAR_PREFERENCES, edgeReveal: true, visible: false });
  });

  it("gives back the values that the panel did not change", async () => {
    const user = userEvent.setup();
    const write = vi.fn<Writer>();
    render(shell(write, { edgeReveal: true }));
    await clickBorder(user);
    expect(write).toHaveBeenLastCalledWith({ ...DEFAULT_SIDEBAR_PREFERENCES, edgeReveal: true, visible: false });
  });

  it("is not written on the first render, or for the temporary width of icons only", async () => {
    const user = userEvent.setup();
    const write = vi.fn<Writer>();
    render(shell(write, { layout: "icon" }));
    await clickBorder(user);
    expect(document.querySelector("[data-icon-expanded='true']")).not.toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it("is not written for the sheet of a narrow screen", async () => {
    setScreenWidth(390);
    const user = userEvent.setup();
    const write = vi.fn<Writer>();
    render(shell(write));
    await user.keyboard("{Control>}b{/Control}");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(write).not.toHaveBeenCalled();
  });

  it("goes only to the latest writer", async () => {
    const user = userEvent.setup();
    const first = vi.fn<Writer>();
    const second = vi.fn<Writer>();
    const { rerender } = render(shell(first));
    rerender(shell(second));
    await clickBorder(user);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
