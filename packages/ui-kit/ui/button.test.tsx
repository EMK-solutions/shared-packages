// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Button } from "./button";

afterEach(cleanup);

function classesOf(element: HTMLElement): string[] {
  return [...element.classList];
}

describe("Button", () => {
  it("renders a button with the default classes", () => {
    render(<Button>Save</Button>);
    const classes = classesOf(screen.getByRole("button", { name: "Save" }));
    expect(classes).toEqual(expect.arrayContaining(["bg-primary", "text-primary-foreground", "h-9", "px-4"]));
  });

  it("changes its classes with the variant and the size", () => {
    render(
      <Button variant="outline" size="sm">
        Cancel
      </Button>,
    );
    const classes = classesOf(screen.getByRole("button", { name: "Cancel" }));
    expect(classes).toEqual(expect.arrayContaining(["border-input", "bg-background", "h-8", "px-3"]));
    expect(classes).not.toContain("bg-primary");
    expect(classes).not.toContain("h-9");
  });

  it("lets className win over a default class of the same kind", () => {
    render(<Button className="h-12">Tall</Button>);
    const classes = classesOf(screen.getByRole("button", { name: "Tall" }));
    expect(classes).toContain("h-12");
    expect(classes).not.toContain("h-9");
  });

  it("renders the child instead of a button with asChild", () => {
    render(
      <Button asChild>
        <a href="/about">About</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "About" });
    expect(link.getAttribute("href")).toBe("/about");
    expect(classesOf(link)).toContain("bg-primary");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("passes the ref to the element", () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref}>Save</Button>);
    expect(ref.current).toBe(screen.getByRole("button", { name: "Save" }));
  });
});
