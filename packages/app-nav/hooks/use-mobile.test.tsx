// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useIsMobile } from "./use-mobile";

const listeners = new Set<() => void>();

function resizeTo(width: number): void {
  window.innerWidth = width;
  listeners.forEach((listener) => listener());
}

beforeEach(() => {
  listeners.clear();
  window.matchMedia = vi.fn().mockReturnValue({
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  });
});
afterEach(cleanup);

function Width(): React.JSX.Element {
  return <p>{useIsMobile() ? "narrow" : "wide"}</p>;
}

describe("useIsMobile", () => {
  it("follows the width of the window, and stops when it is not used", () => {
    resizeTo(768);
    const { result, unmount } = renderHook(useIsMobile);
    expect(window.matchMedia).toHaveBeenCalledWith("(max-width: 767px)");
    expect(result.current).toBe(false);
    act(() => resizeTo(767));
    expect(result.current).toBe(true);
    act(() => resizeTo(768));
    expect(result.current).toBe(false);
    unmount();
    expect(listeners.size).toBe(0);
  });

  it("hydrates as wide on a phone and then becomes narrow, without a mismatch", async () => {
    resizeTo(390);
    const page = document.createElement("div");
    page.innerHTML = renderToString(<Width />);
    expect(page.textContent).toBe("wide");

    const onRecoverableError = vi.fn();
    const root = await act(async () => hydrateRoot(page, <Width />, { onRecoverableError }));
    expect(page.textContent).toBe("narrow");
    expect(onRecoverableError).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});
