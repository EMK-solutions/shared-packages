// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignedInPanel } from "./signed-in-panel";
import { fakeAuthActions, renderAuth, TEST_CONFIG } from "./testing/render-auth";

afterEach(cleanup);

const ACCOUNT = "me@example.com";

function continueTarget(next: string | null): string | null {
  renderAuth(
    <SignedInPanel actions={fakeAuthActions()} config={TEST_CONFIG} account={ACCOUNT} next={next} onSignedOut={vi.fn()} />,
  );
  return screen.getByRole("link", { name: "Continue" }).getAttribute("href");
}

describe("SignedInPanel", () => {
  it("names the account and continues to a safe return address", () => {
    expect(continueTarget("https://app.example/en/jobs")).toBe("https://app.example/en/jobs");
    expect(screen.getByText("You are logged in as me@example.com.")).toBeTruthy();
  });

  it("drops a foreign return address", () => {
    expect(continueTarget("https://evil.example/")).toBe(TEST_CONFIG.landingUrl);
  });

  it.each([
    ["succeeds", { ok: true, value: null } as const],
    ["fails on the server", { ok: false, error: "network" } as const],
  ])("calls onSignedOut once when signing out %s", async (_name, result) => {
    const actions = fakeAuthActions();
    actions.signOut.mockResolvedValue(result);
    const onSignedOut = vi.fn();
    renderAuth(
      <SignedInPanel actions={actions} config={TEST_CONFIG} account={ACCOUNT} next={null} onSignedOut={onSignedOut} />,
    );
    await userEvent.dblClick(screen.getByRole("button", { name: "Use another account" }));
    expect(actions.signOut).toHaveBeenCalledOnce();
    expect(onSignedOut).toHaveBeenCalledOnce();
  });
});
