// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { PasswordField } from "./password-field";
import { renderAuth } from "./testing/render-auth";

afterEach(cleanup);

describe("PasswordField", () => {
  it("shows and hides the password and keeps the value", async () => {
    const user = userEvent.setup();
    renderAuth(<PasswordField id="password" label="Password" />);
    const input = screen.getByLabelText<HTMLInputElement>("Password");
    await user.type(input, "secret text");
    expect(input.type).toBe("password");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect([input.type, input.value]).toEqual(["text", "secret text"]);

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect([input.type, input.value]).toEqual(["password", "secret text"]);
    // The name changes with the state. A pressed state as well would say the opposite.
    expect(screen.getByRole("button", { name: "Show password" }).hasAttribute("aria-pressed")).toBe(false);
  });

  it("links the hint to the input", () => {
    renderAuth(<PasswordField id="password" label="Password" hint="At least 8 characters." />);
    const hintId = screen.getByLabelText("Password").getAttribute("aria-describedby");
    expect(document.getElementById(hintId ?? "")?.textContent).toBe("At least 8 characters.");
  });
});
