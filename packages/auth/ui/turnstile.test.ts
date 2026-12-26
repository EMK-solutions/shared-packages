// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Turnstile, TurnstileRun } from "./turnstile";

type Options = Parameters<Turnstile["render"]>[1];

let runTurnstile: (run: TurnstileRun) => Promise<string | null>;
let abort: AbortController;
let run: TurnstileRun;

/** Turnstile that hands its options to the test. */
function fakeTurnstile(onRender: (options: Options) => void): { render: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> } {
  const fake = {
    render: vi.fn((_box: HTMLElement, options: Options) => {
      onRender(options);
      return "widget-1";
    }),
    remove: vi.fn(),
  };
  window.turnstile = fake;
  return fake;
}

const script = (): HTMLScriptElement | null => document.head.querySelector("script");

beforeEach(async () => {
  vi.resetModules();
  ({ runTurnstile } = await import("./turnstile"));
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  const container = document.createElement("div");
  document.body.append(container);
  abort = new AbortController();
  run = { container, siteKey: "site-key", language: "fr", signal: abort.signal };
});

afterEach(() => {
  vi.useRealTimers();
  delete window.turnstile;
});

describe("runTurnstile", () => {
  it("gives the token and takes the box away", async () => {
    const fake = fakeTurnstile((options) => setTimeout(() => options.callback("token-1")));
    await expect(runTurnstile(run)).resolves.toBe("token-1");
    expect(fake.render.mock.calls[0]?.[1]).toMatchObject({ sitekey: "site-key", language: "fr", appearance: "interaction-only" });
    expect(fake.remove).toHaveBeenCalledExactlyOnceWith("widget-1");
    expect(run.container.childElementCount).toBe(0);
  });

  it.each([
    { page: "", theme: "light" },
    { page: "dark", theme: "dark" },
  ])("looks $theme on a page with the class '$page'", async ({ page, theme }) => {
    document.body.className = page;
    const fake = fakeTurnstile((options) => setTimeout(() => options.callback("token-1")));
    await runTurnstile(run);
    document.body.className = "";
    expect(fake.render.mock.calls[0]?.[1]).toMatchObject({ theme });
  });

  it.each(["error-callback", "timeout-callback", "unsupported-callback"] as const)("gives null on %s", async (name) => {
    fakeTurnstile((options) => setTimeout(() => options[name]()));
    await expect(runTurnstile(run)).resolves.toBeNull();
    expect(run.container.childElementCount).toBe(0);
  });

  it("gives null when Turnstile throws, for example for a wrong site key", async () => {
    fakeTurnstile(() => {
      throw new Error("Invalid sitekey");
    });
    await expect(runTurnstile(run)).resolves.toBeNull();
  });

  it("stops when the form goes away", async () => {
    const fake = fakeTurnstile(() => undefined);
    const token = runTurnstile(run);
    await vi.waitFor(() => expect(fake.render).toHaveBeenCalled());
    abort.abort();
    await expect(token).resolves.toBeNull();
    expect(fake.remove).toHaveBeenCalledOnce();
  });

  it("gives up without an answer, but waits for a person who has to do something", async () => {
    vi.useFakeTimers();
    let options: Options | undefined;
    fakeTurnstile((given) => (options = given));
    const silent = runTurnstile(run);
    await vi.advanceTimersByTimeAsync(20_000);
    await expect(silent).resolves.toBeNull();

    const slow = runTurnstile(run);
    await vi.advanceTimersByTimeAsync(0);
    options?.["before-interactive-callback"]();
    await vi.advanceTimersByTimeAsync(60_000);
    options?.callback("token-2");
    await expect(slow).resolves.toBe("token-2");
  });

  it("loads the script once, and again after it failed", async () => {
    const blocked = runTurnstile(run);
    script()?.onerror?.(new Event("error"));
    await expect(blocked).resolves.toBeNull();
    expect(script()).toBeNull();

    const first = runTurnstile(run);
    const second = runTurnstile(run);
    expect(document.head.querySelectorAll("script")).toHaveLength(1);
    fakeTurnstile((options) => options.callback("token-3"));
    script()?.onload?.(new Event("load"));
    await expect(Promise.all([first, second])).resolves.toEqual(["token-3", "token-3"]);
  });
});
