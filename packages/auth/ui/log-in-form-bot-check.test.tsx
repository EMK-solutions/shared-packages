// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LogInForm } from "./log-in-form";
import { fakeAuthActions, renderAuth, TEST_CONFIG } from "./testing/render-auth";
import { runTurnstile } from "./turnstile";
import type { AuthActions } from "../actions/create-auth-actions";

vi.mock("./turnstile", () => ({ runTurnstile: vi.fn() }));

const EMAIL = "person@example.com";
const CHECKED = { ...TEST_CONFIG, botCheck: { provider: "turnstile", siteKey: "site-key" } } as const;

function renderForm(actions: AuthActions, config = CHECKED as typeof TEST_CONFIG, codeSentTo?: string): void {
  renderAuth(<LogInForm actions={actions} config={config} next={null} onSignedIn={vi.fn()} startWithEmail codeSentTo={codeSentTo} />);
}

async function askForCode(): Promise<void> {
  const field = screen.getByLabelText("Email");
  await userEvent.clear(field);
  await userEvent.type(field, EMAIL);
  await userEvent.click(screen.getByRole("button", { name: "Send code" }));
}

beforeEach(() => {
  let count = 0;
  vi.mocked(runTurnstile).mockReset().mockImplementation(async () => `token-${++count}`);
});
afterEach(cleanup);

describe("LogInForm with a bot check", () => {
  it("sends the token with the address", async () => {
    const actions = fakeAuthActions();
    renderForm(actions);
    await askForCode();
    expect(await screen.findByLabelText("Code from the email")).toBeTruthy();
    expect(actions.sendEmailCode).toHaveBeenCalledExactlyOnceWith({ email: EMAIL, captchaToken: "token-1" });
    expect(vi.mocked(runTurnstile).mock.calls[0]?.[0]).toMatchObject({ siteKey: "site-key", language: "en" });
  });

  it("makes a new check for each new code", async () => {
    const actions = fakeAuthActions();
    vi.mocked(runTurnstile).mockResolvedValueOnce("used");
    renderForm(actions);
    await askForCode();
    await userEvent.click(await screen.findByRole("button", { name: "Use another address" }));
    await askForCode();
    await vi.waitFor(() => expect(actions.sendEmailCode).toHaveBeenCalledTimes(2));
    expect(actions.sendEmailCode.mock.calls.map(([input]) => input.captchaToken)).toEqual(["used", "token-1"]);
  });

  it("checks before it sends again from the code step", async () => {
    const actions = fakeAuthActions();
    renderForm(actions, CHECKED as typeof TEST_CONFIG, EMAIL);
    await userEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    await vi.waitFor(() =>
      expect(actions.sendEmailCode).toHaveBeenCalledExactlyOnceWith({ email: EMAIL, captchaToken: "token-1" }),
    );
  });

  it("sends nothing after a failed check, says so, and can try again", async () => {
    const actions = fakeAuthActions();
    vi.mocked(runTurnstile).mockResolvedValueOnce(null);
    renderForm(actions);
    await askForCode();
    expect(await screen.findByText(/We could not check that you are a person/)).toBeTruthy();
    expect(actions.sendEmailCode).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByLabelText("Code from the email")).toBeTruthy();
  });

  it("stops the check when the form goes away", async () => {
    vi.mocked(runTurnstile).mockImplementation(() => new Promise(() => undefined));
    renderForm(fakeAuthActions());
    await askForCode();
    const signal = vi.mocked(runTurnstile).mock.calls[0]?.[0].signal;
    expect(signal?.aborted).toBe(false);
    cleanup();
    expect(signal?.aborted).toBe(true);
  });

  it("checks nothing on a site without it", async () => {
    const actions = fakeAuthActions();
    renderForm(actions, TEST_CONFIG);
    await askForCode();
    expect(runTurnstile).not.toHaveBeenCalled();
    expect(actions.sendEmailCode).toHaveBeenCalledExactlyOnceWith({ email: EMAIL });
  });
});
