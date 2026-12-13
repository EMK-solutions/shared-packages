// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewPasswordForm } from "./new-password-form";
import { fakeAuthActions, renderAuth } from "./testing/render-auth";
import type { AuthActions } from "../actions/create-auth-actions";

afterEach(cleanup);

const EMAIL = "person@example.com";

async function save(actions: AuthActions, password: string, onSaved = vi.fn()): Promise<void> {
  const user = userEvent.setup();
  renderAuth(<NewPasswordForm actions={actions} userId="user-1" email={EMAIL} onSaved={onSaved} />);
  await user.type(screen.getByLabelText("New password"), password);
  await user.click(screen.getByRole("button", { name: "Save password" }));
}

describe("NewPasswordForm", () => {
  it("saves the password, then goes on", async () => {
    const actions = fakeAuthActions();
    const onSaved = vi.fn();
    await save(actions, "long enough", onSaved);
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(actions.updatePassword).toHaveBeenCalledExactlyOnceWith({ userId: "user-1", password: "long enough" });
  });

  it("shows a failure and does not go on", async () => {
    const actions = fakeAuthActions();
    actions.updatePassword.mockResolvedValue({ ok: false, error: "samePassword" });
    const onSaved = vi.fn();
    await save(actions, "long enough", onSaved);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Choose a password that is different from the current one.",
    );
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("does not call the action with a password under 8 characters", async () => {
    const actions = fakeAuthActions();
    await save(actions, "1234567");
    expect(actions.updatePassword).not.toHaveBeenCalled();
  });

  it("shows the account, read-only and named for a password manager", () => {
    renderAuth(<NewPasswordForm actions={fakeAuthActions()} userId="user-1" email={EMAIL} onSaved={vi.fn()} />, "fr");
    const username = screen.getByLabelText<HTMLInputElement>("Adresse e-mail");
    expect(username).toMatchObject({ value: EMAIL, readOnly: true, hidden: false });
    expect(username.getAttribute("autocomplete")).toBe("username");
    expect(screen.getByRole("heading", { name: "Choisir un nouveau mot de passe" })).toBeTruthy();
  });
});
