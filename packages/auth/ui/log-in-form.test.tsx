// @vitest-environment jsdom

import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LogInForm } from "./log-in-form";
import { fakeAuthActions, renderAuth, TEST_CONFIG } from "./testing/render-auth";
import type { AuthResult } from "../actions/auth-result";
import type { AuthActions } from "../actions/create-auth-actions";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const EMAIL = "person@example.com";
const NEXT = "https://app.example/en/jobs?view=list";
const SENT = `If an account uses ${EMAIL}, we sent it a code. It works once, for 10 minutes.`;
const WRONG_CODE = "This code is wrong or has expired. Check it, or send a new code.";

function renderForm(actions: AuthActions, onSignedIn = vi.fn(), props: { codeSentTo?: string } = {}): void {
  renderAuth(<LogInForm actions={actions} config={TEST_CONFIG} next={NEXT} onSignedIn={onSignedIn} {...props} />);
}

/** Opens the email part, types the address with spaces around it and sends a code. */
async function sendCode(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole("button", { name: "Continue with email" }));
  await user.type(screen.getByLabelText("Email"), ` ${EMAIL} `);
  await user.click(screen.getByRole("button", { name: "Send code" }));
}

function codeField(): HTMLInputElement {
  return screen.getByLabelText<HTMLInputElement>("Code from the email");
}

describe("LogInForm with a code from an email", () => {
  it("shows the address step after Continue with email, not a password", async () => {
    renderForm(fakeAuthActions());
    await userEvent.click(screen.getByRole("button", { name: "Continue with email" }));
    const email = screen.getByLabelText("Email");
    expect([email.getAttribute("type"), email.getAttribute("autocomplete")]).toEqual(["email", "email"]);
    expect(document.activeElement).toBe(email);
    expect(screen.getByText("We send a code to your email address. You need no password.")).toBeTruthy();
    expect(document.querySelector("input[type='password']")).toBeNull();
  });

  it("sends one code to the trimmed address, then names it and puts the focus on the code", async () => {
    const actions = fakeAuthActions();
    renderForm(actions);
    await sendCode(userEvent.setup());

    expect(actions.sendEmailCode).toHaveBeenCalledExactlyOnceWith({ email: EMAIL });
    const status = screen.getByText(SENT).closest("[role='status']");
    expect(status).not.toBeNull();
    expect(document.activeElement).toBe(codeField());
    expect(codeField().getAttribute("aria-describedby")).toBe(status?.id);
  });

  it("names the code field for the phone keyboard and the code from the email", () => {
    renderForm(fakeAuthActions(), vi.fn(), { codeSentTo: EMAIL });
    const field = codeField();
    expect(field.getAttribute("autocomplete")).toBe("one-time-code");
    expect(field.getAttribute("inputmode")).toBe("numeric");
    expect(field.getAttribute("maxlength")).toBe("14");
    expect(field.hasAttribute("pattern")).toBe(false);
    expect(field.hasAttribute("name")).toBe(false);
  });

  it("verifies the digits only of a code with spaces", async () => {
    const actions = fakeAuthActions();
    renderForm(actions, vi.fn(), { codeSentTo: EMAIL });
    await userEvent.type(codeField(), "1234 5678");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(actions.verifyEmailCode).toHaveBeenCalledExactlyOnceWith({ email: EMAIL, code: "12345678" });
  });

  it("refuses 5 digits without a call", async () => {
    const actions = fakeAuthActions();
    renderForm(actions, vi.fn(), { codeSentTo: EMAIL });
    await userEvent.type(codeField(), "12345");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByRole("alert")).textContent).toBe(WRONG_CODE);
    expect(actions.verifyEmailCode).not.toHaveBeenCalled();
  });

  it("keeps the step and the typed code when the server refuses the code", async () => {
    const actions = fakeAuthActions();
    actions.verifyEmailCode.mockResolvedValue({ ok: false, error: "codeInvalid" });
    const onSignedIn = vi.fn();
    renderForm(actions, onSignedIn, { codeSentTo: EMAIL });
    await userEvent.type(codeField(), "87654321");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByRole("alert")).textContent).toBe(WRONG_CODE);
    expect(codeField().value).toBe("87654321");
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("goes back to the address step with the address and no error", async () => {
    const actions = fakeAuthActions();
    actions.verifyEmailCode.mockResolvedValue({ ok: false, error: "codeInvalid" });
    renderForm(actions);
    const user = userEvent.setup();
    await sendCode(user);
    await user.type(codeField(), "87654321");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    await screen.findByRole("alert");

    await user.click(screen.getByRole("button", { name: "Use another address" }));
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe(EMAIL);
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Send code" }));
    expect(codeField().value).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("logs in once, then keeps every button disabled while the page changes", async () => {
    const actions = fakeAuthActions();
    let finish: (result: AuthResult) => void = () => undefined;
    actions.verifyEmailCode.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const onSignedIn = vi.fn();
    renderForm(actions, onSignedIn, { codeSentTo: EMAIL });
    const user = userEvent.setup();
    await user.type(codeField(), "12345678");
    await user.dblClick(screen.getByRole("button", { name: "Log in" }));
    expect(actions.verifyEmailCode).toHaveBeenCalledOnce();

    await act(async () => finish({ ok: true, value: null }));
    expect(onSignedIn).toHaveBeenCalledOnce();
    expect(screen.getAllByRole("button").filter((button) => !button.hasAttribute("disabled"))).toEqual([]);
  });

  it("disables the provider buttons while a code is sent", async () => {
    const actions = fakeAuthActions();
    let finish: (result: AuthResult) => void = () => undefined;
    actions.sendEmailCode.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderForm(actions);
    await sendCode(userEvent.setup());
    expect(screen.getByRole("button", { name: "Continue with Google" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Sending…" }).hasAttribute("disabled")).toBe(true);
    await act(async () => finish({ ok: true, value: null }));
    expect(screen.getByRole("button", { name: "Continue with Google" }).hasAttribute("disabled")).toBe(false);
  });

  it("shows an error of the send at the address step", async () => {
    const actions = fakeAuthActions();
    actions.sendEmailCode.mockResolvedValue({ ok: false, error: "rateLimited" });
    renderForm(actions);
    await sendCode(userEvent.setup());
    expect((await screen.findByRole("alert")).textContent).toBe("Too many attempts. Wait a few minutes and try again.");
    expect(screen.getByLabelText("Email")).toBeTruthy();
  });

  it("sends a new code to the same address, but not within a minute of the last one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const actions = fakeAuthActions();
    renderForm(actions);
    const user = userEvent.setup();
    await sendCode(user);
    const resend = screen.getByRole("button", { name: "Send a new code" });

    await user.click(resend);
    expect(await screen.findByText("You can ask for another email one minute after the last one.")).toBeTruthy();
    expect(actions.sendEmailCode).toHaveBeenCalledOnce();

    vi.setSystemTime(Date.now() + 60_000);
    await user.click(resend);
    expect(
      await screen.findByText(`If an account uses ${EMAIL}, we sent a new code.`),
    ).toBeTruthy();
    expect(actions.sendEmailCode).toHaveBeenCalledTimes(2);
    expect(actions.sendEmailCode).toHaveBeenLastCalledWith({ email: EMAIL });
  });

  it("clears the error of a wrong code when a new code is sent", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const actions = fakeAuthActions();
    actions.verifyEmailCode.mockResolvedValue({ ok: false, error: "codeInvalid" });
    renderForm(actions);
    const user = userEvent.setup();
    await sendCode(user);
    await user.type(codeField(), "87654321");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByRole("alert")).textContent).toBe(WRONG_CODE);

    vi.setSystemTime(Date.now() + 60_000);
    await user.click(screen.getByRole("button", { name: "Send a new code" }));
    await screen.findByText(`If an account uses ${EMAIL}, we sent a new code.`);
    expect(screen.queryByText(WRONG_CODE)).toBeNull();
  });

  it("keeps the error of a wrong code when a new code is refused", async () => {
    const actions = fakeAuthActions();
    actions.verifyEmailCode.mockResolvedValue({ ok: false, error: "codeInvalid" });
    renderForm(actions);
    const user = userEvent.setup();
    await sendCode(user);
    await user.type(codeField(), "87654321");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    await screen.findByText(WRONG_CODE);
    // Within a minute of the last code: nothing is sent.
    await user.click(screen.getByRole("button", { name: "Send a new code" }));
    await screen.findByText("You can ask for another email one minute after the last one.");
    expect(screen.getByText(WRONG_CODE)).toBeTruthy();
  });

  it("starts at the code step for an address", () => {
    renderForm(fakeAuthActions(), vi.fn(), { codeSentTo: EMAIL });
    expect(codeField()).toBeTruthy();
    expect(screen.getByText(SENT)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Continue with email" })).toBeNull();
  });
});

describe("LogInForm with sign-up", () => {
  const config = { ...TEST_CONFIG, signUpEnabled: true };

  it("says that a new person gets an account, and that every address got a code", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    renderAuth(<LogInForm actions={fakeAuthActions()} config={config} next={NEXT} onSignedIn={vi.fn()} />);
    expect(screen.getByText("Log in or sign up")).toBeTruthy();
    expect(screen.getByText("New here? You get an account when you first log in.")).toBeTruthy();
    await sendCode(userEvent.setup());
    expect(screen.getByText(`We sent a code to ${EMAIL}. It works once, for 10 minutes.`)).toBeTruthy();
    vi.setSystemTime(Date.now() + 60_000);
    await userEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(await screen.findByText(`We sent a new code to ${EMAIL}.`)).toBeTruthy();
  });

  it("does not promise an account while sign-up is off", () => {
    renderForm(fakeAuthActions());
    expect(screen.queryByText(/sign up|new here/i)).toBeNull();
  });
});

describe("LogInForm", () => {
  it("has no password field, and no sign-up link even when sign-up is on", () => {
    const config = { ...TEST_CONFIG, signUpEnabled: true };
    const { container } = renderAuth(
      <LogInForm actions={fakeAuthActions()} config={config} next={NEXT} onSignedIn={vi.fn()} startWithEmail />,
    );
    expect(container.querySelector("input[type='password'], a")).toBeNull();
    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows one button per provider and passes the return address on", async () => {
    const actions = fakeAuthActions();
    const config = { ...TEST_CONFIG, providers: ["github"] as const };
    renderAuth(<LogInForm actions={actions} config={config} next={NEXT} onSignedIn={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Continue with GitHub" }));
    expect(actions.signInWithProvider).toHaveBeenCalledExactlyOnceWith({ provider: "github", next: NEXT });
  });

  it("shows one error at a time, next to what failed", async () => {
    const actions = fakeAuthActions();
    actions.signInWithProvider.mockResolvedValue({ ok: false, error: "network" });
    actions.verifyEmailCode.mockResolvedValue({ ok: false, error: "codeInvalid" });
    renderForm(actions, vi.fn(), { codeSentTo: EMAIL });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect((await screen.findByRole("alert")).closest("form")).toBeNull();

    await user.type(codeField(), "12345678");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByText(WRONG_CODE)).closest("form")).not.toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("has no email part when email sign-in is off", () => {
    const config = { ...TEST_CONFIG, emailSignIn: false };
    const form = <LogInForm actions={fakeAuthActions()} config={config} next={null} onSignedIn={vi.fn()} startWithEmail />;
    const { container } = renderAuth(form);
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([
      "Continue with Google",
      "Continue with GitHub",
    ]);
    expect(container.querySelector("input, form, a")).toBeNull();
  });

  it("says how to log in under the title, and shows short button texts", () => {
    renderForm(fakeAuthActions());
    const card = screen.getByRole("region", { name: "Log in" });
    expect(within(card).getByText("Choose how to log in.")).toBeTruthy();
    expect(within(card).getAllByRole("button").map((button) => button.textContent)).toEqual(["Google", "GitHub", "Email"]);
  });

  it("renders both steps in French", async () => {
    renderAuth(<LogInForm actions={fakeAuthActions()} config={TEST_CONFIG} next={null} onSignedIn={vi.fn()} />, "fr");
    const card = within(screen.getByRole("region", { name: "Connexion" }));
    expect(card.getByText("Choisissez comment vous connecter.")).toBeTruthy();
    expect(card.getAllByRole("button").map((button) => button.textContent)).toEqual(["Google", "GitHub", "E-mail"]);
    await userEvent.click(card.getByRole("button", { name: "Continuer avec l'e-mail" }));
    await userEvent.type(card.getByLabelText("Adresse e-mail"), EMAIL);
    await userEvent.click(card.getByRole("button", { name: "Envoyer le code" }));
    expect(card.getByLabelText("Code reçu par e-mail")).toBeTruthy();
    expect(
      card.getByText(
        `Si un compte utilise ${EMAIL}, nous lui avons envoyé un code. Il fonctionne une seule fois, pendant 10 minutes.`,
      ),
    ).toBeTruthy();
    for (const name of ["Se connecter", "Envoyer un nouveau code", "Utiliser une autre adresse"]) {
      expect(card.getByRole("button", { name })).toBeTruthy();
    }
  });
});
