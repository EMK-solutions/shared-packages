// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignInOptions } from "./sign-in-options";
import { renderAuth } from "./testing/render-auth";
import type { SignInOptionsProps } from "./sign-in-options";

afterEach(cleanup);

function renderOptions(props: Partial<SignInOptionsProps> = {}): HTMLElement {
  const { container } = renderAuth(
    <SignInOptions
      config={{ providers: ["google", "github"], emailSignIn: true }}
      disabled={false}
      error={null}
      onProvider={vi.fn()}
      {...props}
    >
      <label>
        Email
        <input />
      </label>
      <input aria-label="Code" />
    </SignInOptions>,
  );
  return container;
}

function buttonNames(): (string | null)[] {
  // The accessible name: the visible text is only the name of the provider.
  return screen.getAllByRole("button").map((button) => button.getAttribute("aria-label") ?? button.textContent);
}

describe("SignInOptions", () => {
  it("lists the providers in the given order, then email, with no field and no separator", () => {
    const container = renderOptions({ config: { providers: ["github", "google"], emailSignIn: true } });
    expect(buttonNames()).toEqual(["Continue with GitHub", "Continue with Google", "Continue with email"]);
    // Short visible text, with the icon; the accessible name contains it.
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["GitHub", "Google", "Email"]);
    expect(container.querySelector("input")).toBeNull();
    expect(screen.queryByText("or")).toBeNull();
  });

  it("replaces the email button with the form and moves the focus to the first field", async () => {
    renderOptions();
    await userEvent.click(screen.getByRole("button", { name: "Continue with email" }));
    expect(buttonNames()).toEqual(["Continue with Google", "Continue with GitHub"]);
    expect(screen.getByText("or")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Email"));
  });

  it.each(["{Enter}", " "])("opens with the keyboard, key %j", async (key) => {
    const user = userEvent.setup();
    renderOptions();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Continue with email");
    await user.keyboard(key);
    expect(document.activeElement).toBe(screen.getByLabelText("Email"));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText("Code"));
  });

  it("shows the form directly without providers, and does not take the focus", () => {
    renderOptions({ config: { providers: [], emailSignIn: true } });
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("or")).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it("has no email button and no form when email sign-in is off", () => {
    const container = renderOptions({ config: { providers: ["google"], emailSignIn: false }, startWithEmail: true });
    expect(buttonNames()).toEqual(["Continue with Google"]);
    expect(container.querySelector("input")).toBeNull();
  });

  it("disables every button while an attempt runs", () => {
    renderOptions({ disabled: true });
    expect(screen.getAllByRole("button").every((button) => button.hasAttribute("disabled"))).toBe(true);
  });
});
