// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SectionSearch } from "./section-search";

afterEach(cleanup);

describe("SectionSearch", () => {
  it("focuses the input and closes on Escape or clear", () => {
    const close = vi.fn();
    render(
      <SectionSearch
        label="Search projects"
        clearLabel="Clear search"
        value=""
        onChange={vi.fn()}
        onClose={close}
      />,
    );
    const input = screen.getByRole("searchbox", { name: "Search projects" });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(close).toHaveBeenCalledTimes(2);
  });
});
