"use client";

import { useCallback, useEffect, useRef } from "react";
import { useLocale } from "use-intl";
import { runTurnstile } from "./turnstile";
import type { RefObject } from "react";
import type { AuthResult } from "../actions/auth-result";
import type { AuthSiteConfig } from "../core/auth-site-config";

/** Gives a new token at each call, because a token works once. Undefined on a site without a bot check. */
export type BotCheck = () => Promise<AuthResult<string | undefined>>;

export interface UseBotCheck {
  /** For the element that shows the check. It must stay on the page while a check runs. */
  boxRef: RefObject<HTMLDivElement | null>;
  check: BotCheck;
}

const FAILED = { ok: false, error: "botCheckFailed" } as const;

/** The check that a person asks for a code. It loads nothing before the first call. */
export function useBotCheck({ botCheck }: Pick<AuthSiteConfig, "botCheck">): UseBotCheck {
  const language = useLocale();
  const boxRef = useRef<HTMLDivElement>(null);
  const running = useRef<AbortController | null>(null);
  const siteKey = botCheck?.siteKey;

  useEffect(() => () => running.current?.abort(), []);

  const check = useCallback<BotCheck>(async () => {
    if (siteKey === undefined) {
      return { ok: true, value: undefined };
    }
    const container = boxRef.current;
    if (container === null) {
      return FAILED;
    }
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const token = await runTurnstile({ container, siteKey, language, signal: controller.signal });
    return token === null ? FAILED : { ok: true, value: token };
  }, [siteKey, language]);

  return { boxRef, check };
}
