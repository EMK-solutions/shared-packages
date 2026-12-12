// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAuthSubmit } from "./use-auth-submit";
import type { AuthResult } from "../actions/auth-result";

afterEach(cleanup);

const succeed = async (): Promise<AuthResult> => ({ ok: true, value: null });
const fail = async (): Promise<AuthResult> => ({ ok: false, error: "network" });

function showPage(persisted: boolean): void {
  act(() => {
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }));
  });
}

describe("useAuthSubmit", () => {
  it("is ready again after a success, and clears the error with the next call", async () => {
    const { result } = renderHook(() => useAuthSubmit());
    await act(() => result.current.submit(fail));
    expect(result.current).toMatchObject({ pending: false, error: "network" });
    await act(() => result.current.submit(succeed));
    expect(result.current).toMatchObject({ pending: false, error: null });
  });

  it("ignores a call while one runs", async () => {
    const { result } = renderHook(() => useAuthSubmit());
    const run = vi.fn(succeed);
    await act(async () => {
      await Promise.all([result.current.submit(run), result.current.submit(run)]);
    });
    expect(run).toHaveBeenCalledOnce();
  });

  it("stays pending after a success with stayPending, not after a failure", async () => {
    const { result } = renderHook(() => useAuthSubmit({ stayPending: true }));
    await act(() => result.current.submit(fail));
    expect(result.current.pending).toBe(false);
    await act(() => result.current.submit(succeed));
    expect(result.current.pending).toBe(true);
  });

  it("is ready again when the Back button restores the page", async () => {
    const { result } = renderHook(() => useAuthSubmit({ stayPending: true }));
    await act(() => result.current.submit(succeed));
    showPage(false);
    expect(result.current.pending).toBe(true);
    showPage(true);
    expect(result.current.pending).toBe(false);

    const run = vi.fn(succeed);
    await act(() => result.current.submit(run));
    expect(run).toHaveBeenCalledOnce();
  });
});
