// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useEmailCode } from "./use-email-code";
import type { AuthResult } from "../actions/auth-result";
import type { AuthActions } from "../actions/create-auth-actions";

const EMAIL = "person@example.com";

function actionsWith(sendEmailCode: AuthActions["sendEmailCode"]): Pick<AuthActions, "sendEmailCode"> {
  return { sendEmailCode: vi.fn<AuthActions["sendEmailCode"]>(sendEmailCode) };
}

describe("useEmailCode", () => {
  it("ignores a second send while one runs", async () => {
    let finish: (result: AuthResult) => void = () => undefined;
    const actions = actionsWith(() => new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useEmailCode(actions));
    act(() => result.current.send(EMAIL));
    act(() => result.current.send("other@example.com"));
    expect(result.current.sending).toBe(true);
    await act(async () => finish({ ok: true, value: null }));
    expect(actions.sendEmailCode).toHaveBeenCalledExactlyOnceWith({ email: EMAIL });
    expect(result.current.sentTo).toBe(EMAIL);
    expect(result.current.sentAt).not.toBeNull();
  });

  it("stays at the address step after a failed send", async () => {
    const actions = actionsWith(async () => ({ ok: false, error: "rateLimited" }));
    const { result } = renderHook(() => useEmailCode(actions));
    await act(async () => result.current.send(EMAIL));
    expect(result.current.sentTo).toBeNull();
    expect(result.current.sendError).toBe("rateLimited");
  });

  it("sends a new code to the address of the last one", async () => {
    const actions = actionsWith(async () => ({ ok: true, value: null }));
    const { result } = renderHook(() => useEmailCode(actions, EMAIL));
    await act(async () => {
      await expect(result.current.resend()).resolves.toEqual({ ok: true, value: null });
    });
    expect(actions.sendEmailCode).toHaveBeenCalledExactlyOnceWith({ email: EMAIL });
    act(() => result.current.markSent(1_000));
    expect(result.current.sentAt).toBe(1_000);
  });

  it("sends nothing new before a first code", async () => {
    const actions = actionsWith(async () => ({ ok: true, value: null }));
    const { result } = renderHook(() => useEmailCode(actions));
    await expect(result.current.resend()).resolves.toEqual({ ok: false, error: "unexpected" });
    expect(actions.sendEmailCode).not.toHaveBeenCalled();
  });

  it("goes back to the address step on restart", () => {
    const { result } = renderHook(() => useEmailCode(actionsWith(async () => ({ ok: true, value: null })), EMAIL));
    act(() => result.current.restart());
    expect(result.current.sentTo).toBeNull();
  });
});
