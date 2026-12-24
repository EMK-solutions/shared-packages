// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Separator } from "./separator";

afterEach(cleanup);

describe("Separator", () => {
  it("is a horizontal line that screen readers skip", () => {
    render(<Separator data-testid="line" />);
    expect(screen.queryByRole("separator")).toBeNull();
    expect(screen.getByTestId("line").className).toContain("h-px w-full");
  });

  it("can be vertical and have a meaning", () => {
    render(<Separator orientation="vertical" decorative={false} className="h-4" />);
    const line = screen.getByRole("separator");
    expect(line.getAttribute("aria-orientation")).toBe("vertical");
    expect(line.className).toContain("h-4");
    expect(line.className).not.toContain("h-full");
  });
});
