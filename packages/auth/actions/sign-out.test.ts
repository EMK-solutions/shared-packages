import { afterEach, describe, expect, it, vi } from "vitest";
import { signOut, SIGN_OUT_LIMIT_MS } from "./sign-out";
import type { AuthClient } from "./sign-out";

function fakeClient(signOutCall: () => Promise<unknown>, startLocalSignOut = vi.fn(() => () => undefined)): AuthClient {
  return { auth: { signOut: signOutCall }, startLocalSignOut } as unknown as AuthClient;
}

afterEach(() => vi.useRealTimers());

describe("signOut", () => {
  it("signs out of this device only by default", async () => {
    const call = vi.fn().mockResolvedValue({ error: null });
    await expect(signOut(fakeClient(call))).resolves.toEqual({ ok: true, value: null });
    expect(call).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
  });

  it.each(["others", "global"] as const)("passes the scope %s on, and keeps the session of this device", async (scope) => {
    const call = vi.fn().mockResolvedValue({ error: null });
    const start = vi.fn();
    await signOut(fakeClient(call, start), scope);
    expect(call).toHaveBeenCalledExactlyOnceWith({ scope });
    expect(start).not.toHaveBeenCalled();
  });

  it("turns a returned and a thrown error into a key", async () => {
    const error = { name: "AuthRetryableFetchError", status: 0 };
    const failed = { ok: false, error: "network" };
    await expect(signOut(fakeClient(vi.fn().mockResolvedValue({ error })))).resolves.toEqual(failed);
    await expect(signOut(fakeClient(vi.fn().mockRejectedValue(error)))).resolves.toEqual(failed);
  });

  it("waits for a slow server, and leaves no timer behind", async () => {
    vi.useFakeTimers();
    const answer = new Promise((resolve) => setTimeout(() => resolve({ error: null }), SIGN_OUT_LIMIT_MS - 1));
    const result = signOut(fakeClient(() => answer));
    await vi.advanceTimersByTimeAsync(SIGN_OUT_LIMIT_MS - 1);
    await expect(result).resolves.toEqual({ ok: true, value: null });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops waiting for a server that never answers", async () => {
    vi.useFakeTimers();
    const result = signOut(fakeClient(() => new Promise(() => undefined)));
    await vi.advanceTimersByTimeAsync(SIGN_OUT_LIMIT_MS);
    await expect(result).resolves.toEqual({ ok: false, error: "network" });
  });
});
