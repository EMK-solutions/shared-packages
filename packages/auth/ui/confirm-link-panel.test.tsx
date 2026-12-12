// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { ConfirmLinkPanel } from "./confirm-link-panel";
import { fakeAuthActions, renderAuth, TEST_CONFIG } from "./testing/render-auth";
import type { AuthActions } from "../actions/create-auth-actions";
import type { EmailLinkType } from "../core/email-link";

afterEach(cleanup);

const NEXT = "https://app.example/en/jobs";

function renderPanel(actions: AuthActions, type: EmailLinkType, next = NEXT, locale: "en" | "fr" = "en"): Mock {
  const onConfirmed = vi.fn();
  renderAuth(
    <ConfirmLinkPanel
      actions={actions}
      config={TEST_CONFIG}
      tokenHash="hash"
      type={type}
      next={next}
      account={null}
      onConfirmed={onConfirmed}
    />,
    locale,
  );
  return onConfirmed;
}

describe("ConfirmLinkPanel", () => {
  it("uses the link only after a click, and only once", async () => {
    const actions = fakeAuthActions();
    const onConfirmed = renderPanel(actions, "email");
    expect(actions.confirmEmailLink).not.toHaveBeenCalled();

    await userEvent.dblClick(screen.getByRole("button", { name: "Confirm" }));

    expect(actions.confirmEmailLink).toHaveBeenCalledExactlyOnceWith({ tokenHash: "hash", type: "email" });
    expect(onConfirmed).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Checking the link…" }).hasAttribute("disabled")).toBe(true);
  });

  it.each<[EmailLinkType, string, string]>([
    ["signup", "Confirm your email address", NEXT],
    ["email", "Confirm your email address", NEXT],
    ["magiclink", "Confirm your email address", NEXT],
    ["email_change", "Confirm your email address", NEXT],
    ["recovery", "Set your password", TEST_CONFIG.paths.updatePassword],
    ["invite", "Set your password", TEST_CONFIG.paths.updatePassword],
  ])("goes to the right address after a %s link", async (type, title, target) => {
    const onConfirmed = renderPanel(fakeAuthActions(), type);
    expect(screen.getByRole("heading", { name: title })).toBeTruthy();
    await userEvent.click(screen.getByRole("button"));
    expect(onConfirmed).toHaveBeenCalledExactlyOnceWith(target);
  });

  it("never opens a foreign address", async () => {
    const onConfirmed = renderPanel(fakeAuthActions(), "email", "https://evil.example/");
    await userEvent.click(screen.getByRole("button"));
    expect(onConfirmed).toHaveBeenCalledExactlyOnceWith(TEST_CONFIG.landingUrl);
  });

  it("explains an expired link, with the focus on the title", async () => {
    const actions = fakeAuthActions();
    actions.confirmEmailLink.mockResolvedValue({ ok: false, error: "linkExpired" });
    const onConfirmed = renderPanel(actions, "recovery", NEXT, "fr");
    await userEvent.click(screen.getByRole("button", { name: "Continuer" }));

    const title = await screen.findByRole("heading", { name: "Cela n'a pas fonctionné" });
    expect(document.activeElement).toBe(title);
    expect(screen.getByText("Ce lien a expiré ou a déjà été utilisé.")).toBeTruthy();
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Demander un nouveau lien de mot de passe" })).toBeTruthy();
  });

  it("offers no password link for an expired confirmation link", async () => {
    const actions = fakeAuthActions();
    actions.confirmEmailLink.mockResolvedValue({ ok: false, error: "linkExpired" });
    renderPanel(actions, "signup");
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await screen.findByRole("heading", { name: "This did not work" });
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(["Go to log in"]);
    expect(screen.getByRole("link").getAttribute("href")).toBe(`/en/auth/login?next=${encodeURIComponent(NEXT)}`);
  });

  it("says whose session ends on this device", () => {
    const props = { config: TEST_CONFIG, tokenHash: "hash", type: "recovery", next: NEXT, onConfirmed: vi.fn() } as const;
    renderAuth(<ConfirmLinkPanel {...props} actions={fakeAuthActions()} account="other@example.com" />);
    const notice = screen.getByText(
      "You are logged in as other@example.com. If you continue, that session ends on this device.",
    );
    expect(screen.getByRole("button", { name: "Continue" }).getAttribute("aria-describedby")).toBe(notice.id);
  });

  it.each<[EmailLinkType, boolean]>([
    ["recovery", true],
    ["invite", true],
    ["email", false],
  ])("with email sign-in off, refuses a %s link: %s", (type, refused) => {
    const props = { tokenHash: "hash", type, next: null, account: null, onConfirmed: vi.fn() };
    const config = { ...TEST_CONFIG, emailSignIn: false };
    renderAuth(<ConfirmLinkPanel {...props} actions={fakeAuthActions()} config={config} />);
    expect(screen.queryByRole("button") === null).toBe(refused);
    expect(screen.queryByText("Signing in with a password is turned off. Log in another way.") !== null).toBe(refused);
  });

  it("allows another try after a network error", async () => {
    const actions = fakeAuthActions();
    actions.confirmEmailLink.mockResolvedValueOnce({ ok: false, error: "network" });
    const onConfirmed = renderPanel(actions, "email");
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect((await screen.findByRole("alert")).textContent).toContain("The sign-in service does not answer.");

    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onConfirmed).toHaveBeenCalledOnce();
  });
});
