// @vitest-environment jsdom

import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LogInForm } from "./log-in-form";
import { fakeAuthActions, renderAuth, TEST_CONFIG } from "./testing/render-auth";
import type { AuthResult } from "../actions/auth-result";

afterEach(cleanup);

const EMAIL = "person@example.com";
const PASSWORD = "correct horse";
const NEXT = "https://app.example/en/jobs?view=list";

async function fillIn(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Continue with email" }));
  await user.type(screen.getByLabelText("Email"), EMAIL);
  await user.type(screen.getByLabelText("Password"), PASSWORD);
  return user;
}

describe("LogInForm", () => {
  it("logs in once on a double click, then stays disabled while the page navigates", async () => {
    const actions = fakeAuthActions();
    let finish: (result: AuthResult) => void = () => undefined;
    actions.signInWithPassword.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const onSignedIn = vi.fn();
    renderAuth(<LogInForm actions={actions} config={TEST_CONFIG} next={null} onSignedIn={onSignedIn} />);
    const user = await fillIn();

    await user.dblClick(screen.getByRole("button", { name: "Log in" }));

    expect(actions.signInWithPassword).toHaveBeenCalledExactlyOnceWith({ email: EMAIL, password: PASSWORD });
    expect(onSignedIn).not.toHaveBeenCalled();
    finish({ ok: true, value: null });
    await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: "Logging in…" }).hasAttribute("disabled")).toBe(true);
  });

  it("shows a failure as a translated alert and keeps the email", async () => {
    const actions = fakeAuthActions();
    actions.signInWithPassword.mockResolvedValue({ ok: false, error: "invalidCredentials" });
    const onSignedIn = vi.fn();
    renderAuth(<LogInForm actions={actions} config={TEST_CONFIG} next={null} onSignedIn={onSignedIn} />);
    const user = await fillIn();

    await user.click(screen.getByRole("button", { name: "Log in" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("The email or password is not correct.");
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe(EMAIL);
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Log in" }).hasAttribute("disabled")).toBe(false);
  });

  it("does not submit without an email and a password", async () => {
    const actions = fakeAuthActions();
    renderAuth(<LogInForm actions={actions} config={TEST_CONFIG} next={null} onSignedIn={vi.fn()} startWithEmail />);
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(actions.signInWithPassword).not.toHaveBeenCalled();
  });

  it("names the fields for a password manager, and gives them no form name", () => {
    const onSignedIn = vi.fn();
    renderAuth(
      <LogInForm actions={fakeAuthActions()} config={TEST_CONFIG} next={null} onSignedIn={onSignedIn} startWithEmail />,
    );
    const email = screen.getByLabelText("Email");
    const password = screen.getByLabelText("Password");
    expect([email.id, email.getAttribute("autocomplete")]).toEqual(["email", "username"]);
    expect([password.id, password.getAttribute("autocomplete")]).toEqual(["password", "current-password"]);
    expect([email, password].some((field) => field.hasAttribute("name"))).toBe(false);
  });

  it("sends the confirmation email again when the address is not confirmed", async () => {
    const actions = fakeAuthActions();
    actions.signInWithPassword.mockResolvedValue({ ok: false, error: "emailNotConfirmed" });
    actions.resendConfirmation.mockResolvedValueOnce({ ok: false, error: "rateLimited" });
    renderAuth(<LogInForm actions={actions} config={TEST_CONFIG} next={NEXT} onSignedIn={vi.fn()} />);
    const user = await fillIn();
    await user.click(screen.getByRole("button", { name: "Log in" }));

    const name = "Send the link again";
    await user.click(await screen.findByRole("button", { name }));
    const region = screen.getByRole("status");
    expect(region.textContent).toBe("");
    await screen.findByText("Too many attempts. Wait a few minutes and try again.");
    await user.click(screen.getByRole("button", { name }));

    await vi.waitFor(() => expect(region.textContent).toBe("Email sent again."));
    expect(screen.getByRole("status")).toBe(region);
    expect(document.activeElement).toBe(screen.getByRole("button", { name }));
    expect(actions.resendConfirmation).toHaveBeenCalledTimes(2);
    expect(actions.resendConfirmation).toHaveBeenLastCalledWith({ email: EMAIL, next: NEXT });
  });

  it("remembers the last confirmation email over another try to log in, for the same address", async () => {
    const actions = fakeAuthActions();
    actions.signInWithPassword.mockResolvedValue({ ok: false, error: "emailNotConfirmed" });
    renderAuth(<LogInForm actions={actions} config={TEST_CONFIG} next={NEXT} onSignedIn={vi.fn()} />);
    const user = await fillIn();
    const logInAndResend = async (): Promise<void> => {
      await user.click(screen.getByRole("button", { name: "Log in" }));
      await user.click(await screen.findByRole("button", { name: "Send the link again" }));
    };
    await logInAndResend();
    await screen.findByText("Email sent again.");

    await logInAndResend();
    await screen.findByText("You can ask for another email one minute after the last one.");
    expect(actions.resendConfirmation).toHaveBeenCalledOnce();

    await user.type(screen.getByLabelText("Email"), ".org");
    await logInAndResend();
    await screen.findByText("Email sent again.");
    expect(actions.resendConfirmation).toHaveBeenLastCalledWith({ email: `${EMAIL}.org`, next: NEXT });
  });

  it("links to sign-up only when it is open, and keeps the return address", () => {
    const form = (signUpEnabled: boolean): React.JSX.Element => (
      <LogInForm
        actions={fakeAuthActions()}
        config={{ ...TEST_CONFIG, signUpEnabled }}
        next={NEXT}
        onSignedIn={vi.fn()}
      />
    );
    renderAuth(form(false));
    expect(screen.queryByText("No account yet?")).toBeNull();
    cleanup();

    renderAuth(form(true));
    expect(screen.getByRole("link", { name: "Create an account" }).getAttribute("href")).toBe(
      `/en/auth/sign-up?next=${encodeURIComponent(NEXT)}`,
    );
  });

  it("shows one button per provider and passes the return address on", async () => {
    const actions = fakeAuthActions();
    const config = { ...TEST_CONFIG, providers: ["github"] as const };
    renderAuth(<LogInForm actions={actions} config={config} next={NEXT} onSignedIn={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Continue with GitHub" }));
    expect(actions.signInWithProvider).toHaveBeenCalledExactlyOnceWith({ provider: "github", next: NEXT });
  });

  it("shows a provider error while the email part is closed", async () => {
    const actions = fakeAuthActions();
    actions.signInWithProvider.mockResolvedValue({ ok: false, error: "network" });
    renderAuth(<LogInForm actions={actions} config={TEST_CONFIG} next={null} onSignedIn={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect((await screen.findByRole("alert")).textContent).toContain("The sign-in service does not answer.");
    expect(screen.queryByLabelText("Email")).toBeNull();
  });

  it("shows one error at a time, next to what failed", async () => {
    const actions = fakeAuthActions();
    actions.signInWithProvider.mockResolvedValue({ ok: false, error: "network" });
    actions.signInWithPassword.mockResolvedValue({ ok: false, error: "invalidCredentials" });
    renderAuth(<LogInForm actions={actions} config={TEST_CONFIG} next={null} onSignedIn={vi.fn()} />);
    const user = await fillIn();
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect((await screen.findByRole("alert")).closest("form")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Log in" }));
    const alert = await screen.findByText("The email or password is not correct.");
    expect(alert.closest("form")).not.toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("has no email part and no password link when email sign-in is off", () => {
    const config = { ...TEST_CONFIG, emailSignIn: false };
    const form = <LogInForm actions={fakeAuthActions()} config={config} next={null} onSignedIn={vi.fn()} startWithEmail />;
    const { container } = renderAuth(form);
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Continue with Google",
      "Continue with GitHub",
    ]);
    expect(container.querySelector("input, form, a")).toBeNull();
  });

  it("renders in French", async () => {
    renderAuth(<LogInForm actions={fakeAuthActions()} config={TEST_CONFIG} next={null} onSignedIn={vi.fn()} />, "fr");
    const card = within(screen.getByRole("region", { name: "Connexion" }));
    await userEvent.click(card.getByRole("button", { name: "Continuer avec l'e-mail" }));
    expect(card.getByRole("button", { name: "Se connecter" })).toBeTruthy();
    expect(card.getByRole("link", { name: "Mot de passe oublié ?" }).getAttribute("href")).toBe("/en/auth/forgot-password");
  });
});
