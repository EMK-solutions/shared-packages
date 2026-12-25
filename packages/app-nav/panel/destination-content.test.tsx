// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "../ui/sidebar";
import type { AppPanelChildList, AppPanelDestination, AppPanelIconAction } from "./app-panel-types";
import { NavSection } from "./nav-section";
import { DEFAULT_SIDEBAR_PREFERENCES } from "./sidebar-preferences";
import { SidebarStyleProvider } from "./use-sidebar-style";

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

afterEach(cleanup);

const body = <p>Shelf list</p>;

function archiveAction(): AppPanelIconAction & { invoke: ReturnType<typeof vi.fn<() => void>> } {
  return { id: "archive", label: "Archive", icon: (props) => <svg {...props} />, invoke: vi.fn<() => void>() };
}

function childList(): AppPanelChildList {
  return {
    available: [],
    visible: [],
    browseAction: { id: "browse", label: "Browse all", invoke: vi.fn() },
    loadingLabel: "Loading",
    emptyLabel: "Empty",
    noMatchesLabel: "No matches",
    searchLabel: "Search",
    clearSearchLabel: "Clear search",
  };
}

function renderLibrary(destination: Partial<AppPanelDestination>, activeDestinationId?: string): void {
  render(
    <SidebarStyleProvider storagePrefix="test" initialPreferences={DEFAULT_SIDEBAR_PREFERENCES}>
      <Sidebar>
        <NavSection
          activeDestinationId={activeDestinationId}
          section={{
            id: "workspace",
            label: "Workspace",
            defaultExpanded: true,
            destinations: [{ id: "library", label: "Library", href: "#library", ...destination }],
          }}
        />
      </Sidebar>
    </SidebarStyleProvider>,
  );
}

const button = (name: string): HTMLElement => screen.getByRole("button", { name });
const link = (): HTMLElement => screen.getByRole("link", { name: "Library" });

describe("the content below a destination", () => {
  it("is not rendered while it is folded, but the toggle has its target", () => {
    renderLibrary({ content: { body } });
    const toggle = button("Expand Library");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Shelf list")).toBeNull();
    const target = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(target).not.toBeNull();
    expect(target?.closest("[hidden]")).not.toBeNull();
  });

  it("is in a group with the label of the destination", () => {
    renderLibrary({ content: { body, defaultExpanded: true } });
    const toggle = button("Collapse Library");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const group = screen.getByRole("group", { name: "Library" });
    expect(within(group).getByText("Shelf list")).toBeTruthy();
    expect(group.id).toBe(toggle.getAttribute("aria-controls"));
    expect(group.closest("[hidden]")).toBeNull();
  });

  it("has a toggle and a trailing action that do not trigger each other or the link", () => {
    const trailingAction = archiveAction();
    renderLibrary({ trailingAction, content: { body } });
    const onLinkClick = vi.fn();
    link().addEventListener("click", onLinkClick);
    fireEvent.click(button("Expand Library"));
    expect(screen.getByText("Shelf list")).toBeTruthy();
    expect(trailingAction.invoke).not.toHaveBeenCalled();
    fireEvent.click(button("Archive"));
    expect(trailingAction.invoke).toHaveBeenCalledOnce();
    expect(screen.getByText("Shelf list")).toBeTruthy();
    expect(onLinkClick).not.toHaveBeenCalled();
  });

  it("puts the link, the trailing action and the toggle in this order", () => {
    renderLibrary({ trailingAction: archiveAction(), content: { body } });
    const row = link().closest("li");
    expect([...row?.querySelectorAll("a, button") ?? []]).toEqual([link(), button("Archive"), button("Expand Library")]);
    expect(row?.querySelector("[tabindex]")).toBeNull();
  });

  it("keeps space for the trailing action and the toggle", () => {
    renderLibrary({ trailingAction: archiveAction(), content: { body } });
    expect([...button("Archive").classList]).toEqual(expect.arrayContaining(["right-12", "md:right-7"]));
    expect([...link().classList]).toEqual(expect.arrayContaining([
      "group-has-data-[sidebar=menu-action]/menu-item:pr-20",
      "md:group-has-data-[sidebar=menu-action]/menu-item:pr-14",
    ]));
  });

  it.each([
    ["trailing action", { trailingAction: archiveAction() }, "Archive"],
    ["toggle", { content: { body } }, "Expand Library"],
  ])("keeps the usual place and space for a %s alone", (_name, destination, label) => {
    renderLibrary(destination);
    expect([...button(label).classList]).toContain("right-1");
    expect(button(label).className).not.toMatch(/right-(12|7)/);
    expect([...link().classList]).toContain("group-has-data-[sidebar=menu-action]/menu-item:pr-8");
    expect(link().className).not.toMatch(/pr-(20|14)/);
  });

  it("unfolds again with a click on the active destination", () => {
    renderLibrary({ content: { body } }, "library");
    fireEvent.click(button("Collapse Library"));
    expect(screen.queryByText("Shelf list")).toBeNull();
    fireEvent.click(link());
    expect(screen.getByText("Shelf list")).toBeTruthy();
  });

  it("uses the words of the app in the name of the toggle", () => {
    renderLibrary({ content: { body, expandLabel: "Open", collapseLabel: "Close" } });
    fireEvent.click(button("Open Library"));
    expect(button("Close Library")).toBeTruthy();
  });

  it("is not there for a disabled destination", () => {
    renderLibrary({ disabled: true, content: { body, defaultExpanded: true } });
    expect(screen.queryByRole("button", { name: /(Expand|Collapse) Library/ })).toBeNull();
    expect(screen.queryByText("Shelf list")).toBeNull();
  });

  it("adds nothing to a destination without content", () => {
    renderLibrary({});
    expect(screen.queryByRole("button", { name: /(Expand|Collapse) Library/ })).toBeNull();
    expect(link().closest("ul")?.querySelectorAll("li")).toHaveLength(1);
  });

  it("comes after the child list, which stays when the content is folded", () => {
    renderLibrary({ children: childList(), content: { body, defaultExpanded: true } });
    const position = button("Browse all").compareDocumentPosition(screen.getByText("Shelf list"));
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(button("Collapse Library"));
    expect(screen.queryByText("Shelf list")).toBeNull();
    expect(button("Browse all")).toBeTruthy();
  });
});
