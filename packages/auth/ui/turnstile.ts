"use client";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** How long the script may load, and how long the check may run before it asks the person to do something. */
const WAIT_MS = 20_000;

/** The part of the options of Turnstile that is used here. */
interface TurnstileOptions {
  sitekey: string;
  language: string;
  appearance: "interaction-only";
  size: "flexible";
  theme: "light" | "dark";
  retry: "never";
  callback: (token: string) => void;
  "error-callback": () => boolean;
  "timeout-callback": () => void;
  "unsupported-callback": () => void;
  "before-interactive-callback": () => void;
}

export interface Turnstile {
  render(container: HTMLElement, options: TurnstileOptions): string | null | undefined;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

export interface TurnstileRun {
  /** The box of the check appears in it, only when the person has to do something. */
  container: HTMLElement;
  siteKey: string;
  language: string;
  /** Stops the check, for example when the form goes away. */
  signal: AbortSignal;
}

let loading: Promise<Turnstile | null> | null = null;

function addScript(): Promise<Turnstile | null> {
  return new Promise((resolve) => {
    const script = document.createElement("script");
    const timer = setTimeout(() => finish(null), WAIT_MS);
    function finish(turnstile: Turnstile | null): void {
      clearTimeout(timer);
      if (turnstile === null) {
        script.remove();
      }
      resolve(turnstile);
    }
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => finish(window.turnstile ?? null);
    script.onerror = () => finish(null);
    document.head.append(script);
  });
}

/** Loads the script once for the page. After a failure, the next call tries again. */
async function loadTurnstile(): Promise<Turnstile | null> {
  if (window.turnstile) {
    return window.turnstile;
  }
  loading ??= addScript();
  const turnstile = await loading;
  if (turnstile === null) {
    loading = null;
  }
  return turnstile;
}

/** A token that works once, or null when there is none. Each run is a new check. It never throws. */
export async function runTurnstile({ container, siteKey, language, signal }: TurnstileRun): Promise<string | null> {
  const turnstile = await loadTurnstile();
  if (turnstile === null || signal.aborted) {
    return null;
  }
  const box = document.createElement("div");
  container.append(box);
  let widgetId: string | null | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string | null>((resolve) => {
      const fail = (): void => resolve(null);
      signal.addEventListener("abort", fail, { once: true });
      timer = setTimeout(fail, WAIT_MS);
      widgetId = turnstile.render(box, {
        sitekey: siteKey,
        language,
        appearance: "interaction-only",
        size: "flexible",
        // As in the theme of `@emk/ui-kit`. By default, Turnstile follows the device, also on a page that is always light.
        theme: container.closest(".dark") ? "dark" : "light",
        retry: "never",
        callback: resolve,
        "error-callback": () => {
          fail();
          // Says that the error is handled, so Turnstile does not write it to the console.
          return true;
        },
        "timeout-callback": fail,
        "unsupported-callback": fail,
        // A person may take their time. Turnstile has its own limit from here on.
        "before-interactive-callback": () => clearTimeout(timer),
      });
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (widgetId) {
      turnstile.remove(widgetId);
    }
    box.remove();
  }
}
