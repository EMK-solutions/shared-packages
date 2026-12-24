// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Skeleton } from "./skeleton";

afterEach(cleanup);

it("takes its size and shape from the caller", () => {
  render(<Skeleton data-testid="skeleton" className="h-4 rounded-full" />);
  const { className } = screen.getByTestId("skeleton");
  expect(className).toContain("h-4 rounded-full");
  expect(className).not.toContain("rounded-md");
});
