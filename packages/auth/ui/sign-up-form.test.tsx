// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignUpForm } from "./sign-up-form";
import { fakeAuthActions, renderAuth, TEST_CONFIG } from "./testing/render-auth";
import type { AuthActions } from "../actions/create-auth-actions";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const EMAIL = "new@example.com";
const NEXT = "https://app.example/en/jobs";

async function signUp(actions: AuthActions, password: string, onSignedIn = vi.fn()): Promise<void> {
  const user = userEvent.setup();
  renderAuth(<SignUpForm actions={actions} config={TEST_CONFIG} next={NEXT} onSignedIn={onSignedIn} />);
  await user.click(screen.getByRole("button", { name: "Continue with email" }));
  await user.type(screen.getByLabelText("Email"), EMAIL);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Create account" }));
}

describe("SignUpForm", () => {
  it("shows the email-sent panel with the focus on its title", async () => {
    const actions = fakeAuthActions();
    const onSignedIn = vi.fn();
    await signUp(actions, "long enough", onSignedIn);

    const title = await screen.findByRole("heading", { name: "Check your email" });
    expect(document.activeElement).toBe(title);
    expect(screen.getByText(`We sent a link to ${EMAIL}. Open it to confirm your address.`)).toBeTruthy();
    expect(actions.signUp).toHaveBeenCalledExactlyOnceWith({ email: EMAIL, password: "long enough", next: NEXT });
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("sends the confirmation email again to the same address", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    const actions = fakeAuthActions();
    await signUp(actions, "long enough");
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    await userEvent.click(screen.getByRole("button", { name: "Send again" }));
    expect(actions.resendConfirmation).toHaveBeenCalledExactlyOnceWith({ email: EMAIL, next: NEXT });
  });

  it("goes on when the account needs no confirmation", async () => {
    const actions = fakeAuthActions();
    actions.signUp.mockResolvedValue({ ok: true, value: { signedIn: true } });
    const onSignedIn = vi.fn();
    await signUp(actions, "long enough", onSignedIn);
    await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
    expect(screen.queryByRole("heading", { name: "Check your email" })).toBeNull();
  });

  it("shows a failure and keeps the form", async () => {
    const actions = fakeAuthActions();
    actions.signUp.mockResolvedValue({ ok: false, error: "accountExists" });
    await signUp(actions, "long enough");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "An account with this email already exists. Log in instead.",
    );
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe(EMAIL);
  });

  it("does not call the action with a password under 8 characters", async () => {
    const actions = fakeAuthActions();
    await signUp(actions, "1234567");
    expect(actions.signUp).not.toHaveBeenCalled();
  });

  it("also refuses a short password that the browser did not check", async () => {
    const actions = fakeAuthActions();
    renderAuth(<SignUpForm actions={actions} config={TEST_CONFIG} next={null} onSignedIn={vi.fn()} startWithEmail />);
    const button = screen.getByRole("button", { name: "Create account" });
    fireEvent.submit(button.closest("form") as HTMLFormElement);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "This password is too weak. Choose a longer or less common one.",
    );
    expect(actions.signUp).not.toHaveBeenCalled();
  });

  it("creates the account with a provider, and hides the password until email is chosen", async () => {
    const actions = fakeAuthActions();
    const { container } = renderAuth(
      <SignUpForm actions={actions} config={TEST_CONFIG} next={NEXT} onSignedIn={vi.fn()} />,
    );
    expect(container.querySelector("input")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(actions.signInWithProvider).toHaveBeenCalledExactlyOnceWith({ provider: "google", next: NEXT });
  });

  it("describes the fields and links to log-in with the return address", () => {
    renderAuth(
      <SignUpForm actions={fakeAuthActions()} config={TEST_CONFIG} next={NEXT} onSignedIn={vi.fn()} startWithEmail />,
      "fr",
    );
    expect(screen.getByLabelText("Adresse e-mail").getAttribute("autocomplete")).toBe("email");
    const password = screen.getByLabelText("Mot de passe");
    expect(password.getAttribute("autocomplete")).toBe("new-password");
    expect(password.getAttribute("minlength")).toBe("8");
    expect(screen.getByText("Au moins 8 caractères.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Connexion" }).getAttribute("href")).toBe(
      `/en/auth/login?next=${encodeURIComponent(NEXT)}`,
    );
  });
});
