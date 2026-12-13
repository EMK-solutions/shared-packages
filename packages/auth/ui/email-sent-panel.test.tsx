// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmailSentPanel } from "./email-sent-panel";
import { renderAuth, TEST_CONFIG } from "./testing/render-auth";
import type { AuthResult } from "../actions/auth-result";

const EMAIL = "person@example.com";
const TOO_EARLY = "You can ask for another email one minute after the last one.";

type Resend = () => Promise<AuthResult>;
const succeeding = (): ReturnType<typeof vi.fn<Resend>> => vi.fn<Resend>(async () => ({ ok: true, value: null }));

interface PanelOptions {
  kind?: "confirmation" | "recovery";
  locale?: "en" | "fr";
}

function renderPanel(onResend: Resend, { kind = "confirmation", locale }: PanelOptions = {}): void {
  renderAuth(<EmailSentPanel kind={kind} email={EMAIL} onResend={onResend} config={TEST_CONFIG} />, locale);
}

async function wait(seconds: number): Promise<void> {
  await act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
}

/** The only button. It keeps its text and can always be pressed. */
function resendButton(): HTMLElement {
  const button = screen.getByRole("button");
  expect(button.textContent).toBe("Send the link again");
  expect(button.hasAttribute("disabled")).toBe(false);
  return button;
}

async function pressResend(): Promise<void> {
  await act(async () => {
    fireEvent.click(resendButton());
  });
}

const statusText = (): string | null => screen.getByRole("status").textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("EmailSentPanel", () => {
  it("moves the focus to the title, and the description belongs to it", () => {
    renderPanel(succeeding());
    const title = screen.getByRole("heading", { name: "Check your email" });
    expect(document.activeElement).toBe(title);
    const description = document.getElementById(title.getAttribute("aria-describedby") ?? "");
    expect(description?.textContent).toBe(`We sent a link to ${EMAIL}. Open it to confirm your address.`);
  });

  it("never sends without a click, and shows no wait and runs no timer", async () => {
    const onResend = succeeding();
    renderPanel(onResend);
    const before = document.body.textContent;
    await wait(10 * 60);
    expect(onResend).not.toHaveBeenCalled();
    expect(document.body.textContent).toBe(before);
    expect(vi.getTimerCount()).toBe(0);
    resendButton();
  });

  it("explains a click within the minute without a request, and keeps the focus on the button", async () => {
    const onResend = succeeding();
    renderPanel(onResend);
    const region = screen.getByRole("status");
    expect(region.textContent).toBe("");
    resendButton().focus();
    await wait(59);
    await pressResend();
    expect(onResend).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toBe(region);
    expect(region.textContent).toBe(TOO_EARLY);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.activeElement).toBe(resendButton());

    await wait(5 * 60);
    expect(onResend).not.toHaveBeenCalled();
  });

  it("sends on a click after the minute, and each send starts the minute again", async () => {
    const onResend = succeeding();
    renderPanel(onResend);
    await wait(60);
    resendButton().focus();
    await pressResend();
    expect(onResend).toHaveBeenCalledTimes(1);
    expect(statusText()).toBe("Email sent again.");
    expect(document.activeElement).toBe(resendButton());

    await wait(59);
    await pressResend();
    expect(onResend).toHaveBeenCalledTimes(1);
    expect(statusText()).toBe(TOO_EARLY);

    await wait(1);
    await pressResend();
    expect(onResend).toHaveBeenCalledTimes(2);
    expect(statusText()).toBe("Email sent again.");
  });

  it("sends once when the button is pressed again during a send", async () => {
    let finish: (result: AuthResult) => void = () => undefined;
    const onResend = vi.fn<Resend>(() => new Promise((resolve) => (finish = resolve)));
    renderPanel(onResend);
    await wait(60);
    await pressResend();
    await pressResend();
    expect(onResend).toHaveBeenCalledOnce();
    expect(statusText()).toBe("");
    await act(async () => finish({ ok: true, value: null }));
    expect(statusText()).toBe("Email sent again.");
  });

  it("sends when the clock of the device was set back", async () => {
    const onResend = succeeding();
    renderPanel(onResend);
    vi.setSystemTime(Date.now() - 3_600_000);
    await pressResend();
    expect(onResend).toHaveBeenCalledOnce();
  });

  it("does not say after a resend that a password email went out", async () => {
    renderPanel(succeeding(), { kind: "recovery" });
    await pressResend();
    expect(statusText()).toBe(TOO_EARLY);
    await wait(60);
    await pressResend();
    expect(statusText()).toBe(`If an account uses ${EMAIL}, we sent the link again.`);
  });

  it("shows a failed resend as an alert and allows another try at once", async () => {
    const onResend = succeeding();
    onResend.mockResolvedValueOnce({ ok: false, error: "rateLimited" });
    renderPanel(onResend);
    await wait(60);
    await pressResend();
    expect(screen.getByRole("alert").textContent).toBe("Too many attempts. Wait a few minutes and try again.");
    expect(statusText()).toBe("");

    await pressResend();
    expect(onResend).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(statusText()).toBe("Email sent again.");
  });

  it("renders in French", async () => {
    renderPanel(succeeding(), { locale: "fr" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Renvoyer le lien" }));
    });
    expect(statusText()).toBe("Vous pouvez demander un autre e-mail une minute après le dernier envoi.");
  });
});
