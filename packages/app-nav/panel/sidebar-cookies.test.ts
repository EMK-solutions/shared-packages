// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { readSidebarPreferences, writeSidebarChange, writeSidebarEdgeReveal, writeSidebarFloat, writeSidebarHideOnItem, writeSidebarPreferences } from "./sidebar-cookies";
import { DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "./sidebar-preferences";

afterEach(() => {
  for (const cookie of document.cookie.split(";")) {
    document.cookie = `${cookie.split("=")[0].trim()}=; path=/; max-age=0`;
  }
});

describe("readSidebarPreferences", () => {
  it("defaults to expanded, shown, and every option off", () => {
    expect(readSidebarPreferences("", "a")).toEqual({
      layout: "expanded",
      visible: true,
      edgeReveal: false,
      floatOverPage: false,
      hideOnItemSelect: false,
    });
  });

  it("reads the cookies of its prefix among other cookies", () => {
    const cookies = "x=1; a_sidebar_layout=icon; a_sidebar_visible=false; b_sidebar_layout=expanded; sidebar_float=true";
    expect(readSidebarPreferences(cookies, "a")).toEqual({ ...DEFAULT_SIDEBAR_PREFERENCES, layout: "icon", visible: false });
    expect(readSidebarPreferences(cookies, "b")).toEqual(DEFAULT_SIDEBAR_PREFERENCES);
  });

  it("turns an option on only for the exact value true", () => {
    expect(readSidebarPreferences("a_sidebar_edge_reveal=true", "a").edgeReveal).toBe(true);
    expect(readSidebarPreferences("a_sidebar_edge_reveal=false", "a").edgeReveal).toBe(false);
    expect(readSidebarPreferences("a_sidebar_edge_reveal=1", "a").edgeReveal).toBe(false);
  });

  it("ignores an unknown layout", () => {
    expect(readSidebarPreferences("a_sidebar_layout=wide", "a").layout).toBe("expanded");
  });

  it("takes only the missing values from the earlier preferences", () => {
    const earlier: SidebarPreferences = {
      layout: "icon",
      visible: false,
      edgeReveal: true,
      floatOverPage: true,
      hideOnItemSelect: true,
    };
    expect(readSidebarPreferences("", "a", earlier)).toEqual(earlier);
    expect(readSidebarPreferences("a_sidebar_visible=true; a_sidebar_float=false", "a", earlier))
      .toEqual({ ...earlier, visible: true, floatOverPage: false });
  });
});

describe("the write functions", () => {
  it("store what is read back, and nothing for another prefix", () => {
    writeSidebarEdgeReveal("a", true);
    writeSidebarFloat("a", true);
    writeSidebarHideOnItem("a", true);
    writeSidebarPreferences("a", "icon", false);
    expect(readSidebarPreferences(document.cookie, "a")).toEqual({
      layout: "icon",
      visible: false,
      edgeReveal: true,
      floatOverPage: true,
      hideOnItemSelect: true,
    });
    expect(readSidebarPreferences(document.cookie, "b")).toEqual(DEFAULT_SIDEBAR_PREFERENCES);
  });

  it("write only the values of a change, also false", () => {
    writeSidebarChange("a", { visible: false, floatOverPage: undefined, hideOnItemSelect: true });
    expect(document.cookie.split("; ").sort()).toEqual(["a_sidebar_hide_on_item=true", "a_sidebar_visible=false"]);
  });
});
