// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, expect, it } from "vitest";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

beforeAll(() => {
  // jsdom has none, and the tooltip measures its trigger.
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});

afterEach(cleanup);

it("describes its trigger when that gets the focus", async () => {
  render(
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger>Save</TooltipTrigger>
        <TooltipContent>Saves the draft</TooltipContent>
      </Tooltip>
    </TooltipProvider>,
  );
  expect(screen.queryByRole("tooltip")).toBeNull();
  await userEvent.setup().tab();
  expect(screen.getByRole("tooltip").textContent).toBe("Saves the draft");
  expect(screen.getByRole("button", { name: "Save", description: "Saves the draft" })).toBeTruthy();
});
