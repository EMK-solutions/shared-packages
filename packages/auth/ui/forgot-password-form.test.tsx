// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ForgotPasswordForm } from "./forgot-password-form";
import { fakeAuthActions, renderAuth, TEST_CONFIG } from "./testing/render-auth";
import type { AuthActions } from "../actions/create-auth-actions";

afterEach(cleanup);

const EMAIL = "person@example.com";

async function requestLink(actions: AuthActions): Promise<void> {
  const user = userEvent.setup();
  renderAuth(<ForgotPasswordForm actions={actions} config={TEST_CONFIG} />);
  await user.type(screen.getByLabelText("Email"), EMAIL);
  await user.click(screen.getByRole("button", { name: "Send the link" }));
}

describe("ForgotPasswordForm", () => {
  it("sends the link and does not say whether the account exists", async () => {
    const actions = fakeAuthActions();
    await requestLink(actions);
    const title = await screen.findByRole("heading", { name: "Check your email" });
    expect(document.activeElement).toBe(title);
    expect(
      screen.getByText(`If an account uses ${EMAIL}, we sent a link to choose a new password.`),
    ).toBeTruthy();
    expect(actions.requestPasswordReset).toHaveBeenCalledExactlyOnceWith({ email: EMAIL });
  });

  it("shows a failure and keeps the form", async () => {
    const actions = fakeAuthActions();
    actions.requestPasswordReset.mockResolvedValue({ ok: false, error: "network" });
    await requestLink(actions);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "The sign-in service does not answer. Check your connection and try again.",
    );
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe(EMAIL);
  });

  it("links back to log-in, in French too", () => {
    renderAuth(<ForgotPasswordForm actions={fakeAuthActions()} config={TEST_CONFIG} />, "fr");
    expect(screen.getByRole("link", { name: "Retour à la connexion" }).getAttribute("href")).toBe("/en/auth/login");
  });
});
