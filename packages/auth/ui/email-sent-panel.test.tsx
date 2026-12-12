// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmailSentPanel } from "./email-sent-panel";
import { renderAuth, TEST_CONFIG } from "./testing/render-auth";
import type { AuthResult } from "../actions/auth-result";

const EMAIL = "person@example.com";

function renderPanel(onResend: () => Promise<AuthResult>, kind: "confirmation" | "recovery" = "confirmation"): { unmount: () => void } {
  return renderAuth(<EmailSentPanel kind={kind} email={EMAIL} onResend={onResend} config={TEST_CONFIG} />);
}

async function wait(seconds: number): Promise<void> {
  await act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
}

async function pressResend(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole("button"));
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("EmailSentPanel", () => {
  it("moves the focus to the title, and the description belongs to it", () => {
    renderPanel(vi.fn());
    const title = screen.getByRole("heading", { name: "Check your email" });
    expect(document.activeElement).toBe(title);
    const description = document.getElementById(title.getAttribute("aria-describedby") ?? "");
    expect(description?.textContent).toBe(`We sent a link to ${EMAIL}. Open it to confirm your address.`);
  });

  it("allows a resend only after a minute, and starts the wait again after it", async () => {
    const onResend = vi.fn(async (): Promise<AuthResult> => ({ ok: true, value: null }));
    renderPanel(onResend);
    expect(screen.getByRole("button", { name: "Send again in 60 s" }).hasAttribute("disabled")).toBe(true);
    await pressResend();
    await wait(59);
    expect(screen.getByRole("button", { name: "Send again in 1 s" }).hasAttribute("disabled")).toBe(true);
    expect(onResend).not.toHaveBeenCalled();

    await wait(1);
    expect(screen.getByRole("button", { name: "Send again" }).hasAttribute("disabled")).toBe(false);
    await pressResend();

    expect(onResend).toHaveBeenCalledOnce();
    expect(screen.getByRole("status").textContent).toBe("Email sent again.");
    expect(screen.getByRole("button", { name: "Send again in 60 s" })).toBeTruthy();
  });

  it("does not say after a resend that a password email went out", async () => {
    renderPanel(async () => ({ ok: true, value: null }), "recovery");
    await wait(60);
    await pressResend();
    expect(screen.getByRole("status").textContent).toBe(`If an account uses ${EMAIL}, we sent the link again.`);
  });

  it("shows a failed resend and allows another try", async () => {
    renderPanel(async () => ({ ok: false, error: "rateLimited" }));
    await wait(60);
    await pressResend();
    expect(screen.getByRole("alert").textContent).toBe("Too many attempts. Wait a few minutes and try again.");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("button", { name: "Send again" }).hasAttribute("disabled")).toBe(false);
  });

  it("stops the timer after the wait and on unmount", async () => {
    const { unmount } = renderPanel(vi.fn());
    await wait(60);
    expect(vi.getTimerCount()).toBe(0);
    unmount();

    const second = renderPanel(vi.fn());
    expect(vi.getTimerCount()).toBe(1);
    second.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
