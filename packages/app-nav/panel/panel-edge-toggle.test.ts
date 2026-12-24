import { describe, expect, it } from "vitest";
import { isDockedOpen, nextAfterBorder, nextAfterIconClick, nextAfterShortcut } from "./panel-edge-toggle";

describe("nextAfterBorder", () => {
  it("hides an expanded panel and keeps the layout", () => {
    expect(nextAfterBorder({ layout: "expanded", visible: true, iconExpanded: false })).toEqual({
      layout: "expanded",
      visible: false,
      iconExpanded: false,
    });
  });

  it("toggles an icons-only panel between the rail and the full docked panel", () => {
    const rail = { layout: "icon" as const, visible: true, iconExpanded: false };
    const full = nextAfterBorder(rail);
    expect(full).toEqual({ layout: "icon", visible: true, iconExpanded: true });
    expect(nextAfterBorder(full)).toEqual(rail);
  });

  it("does nothing for a hidden panel", () => {
    const hidden = { layout: "expanded" as const, visible: false, iconExpanded: false };
    expect(nextAfterBorder(hidden)).toEqual(hidden);
  });
});

describe("nextAfterIconClick", () => {
  it("hides a shown expanded panel and shows it again without changing the layout", () => {
    const expanded = { layout: "expanded" as const, visible: true, iconExpanded: false };
    const hidden = nextAfterIconClick(expanded);
    expect(hidden).toEqual({ layout: "expanded", visible: false, iconExpanded: false });
    expect(nextAfterIconClick(hidden)).toEqual(expanded);
  });

  it("toggles an icons-only panel between the rail and the full docked panel", () => {
    const rail = { layout: "icon" as const, visible: true, iconExpanded: false };
    const full = nextAfterIconClick(rail);
    expect(full).toEqual({ layout: "icon", visible: true, iconExpanded: true });
    expect(nextAfterIconClick(full)).toEqual(rail);
  });

  it("shows a hidden icons-only panel as the rail", () => {
    expect(nextAfterIconClick({ layout: "icon", visible: false, iconExpanded: true })).toEqual({
      layout: "icon",
      visible: true,
      iconExpanded: false,
    });
  });

});

describe("isDockedOpen", () => {
  const expanded = { layout: "expanded", visible: true, iconExpanded: false } as const;
  const rail = { layout: "icon", visible: true, iconExpanded: false } as const;

  it("counts the full panel, also the temporary one of Icons only", () => {
    expect(isDockedOpen(expanded, false)).toBe(true);
    expect(isDockedOpen({ ...rail, iconExpanded: true }, false)).toBe(true);
  });

  it("leaves out the rail, a hidden panel and a floating panel", () => {
    expect(isDockedOpen(rail, false)).toBe(false);
    expect(isDockedOpen({ ...expanded, visible: false }, false)).toBe(false);
    expect(isDockedOpen(expanded, true)).toBe(false);
  });
});

describe("nextAfterShortcut", () => {
  it("follows the border while the panel is shown", () => {
    expect(nextAfterShortcut({ layout: "expanded", visible: true, iconExpanded: false }).visible).toBe(false);
    expect(nextAfterShortcut({ layout: "icon", visible: true, iconExpanded: false })).toEqual({
      layout: "icon",
      visible: true,
      iconExpanded: true,
    });
  });

  it("shows a hidden panel in its current layout", () => {
    expect(nextAfterShortcut({ layout: "icon", visible: false, iconExpanded: false })).toEqual({
      layout: "icon",
      visible: true,
      iconExpanded: false,
    });
  });
});
