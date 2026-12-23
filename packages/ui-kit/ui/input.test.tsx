// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Input } from "./input";

afterEach(cleanup);

describe("Input", () => {
  it("passes the type, disabled and the ref to the element", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Input type="email" disabled ref={ref} aria-label="Email" />);
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Email" });
    expect(input.type).toBe("email");
    expect(input.disabled).toBe(true);
    expect(ref.current).toBe(input);
  });

  it("lets className win over a default class of the same kind", () => {
    render(<Input className="h-12" aria-label="Name" />);
    const classes = [...screen.getByRole("textbox", { name: "Name" }).classList];
    expect(classes).toContain("h-12");
    expect(classes).not.toContain("h-9");
  });
});
