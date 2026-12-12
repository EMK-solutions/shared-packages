"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthResult } from "../actions/auth-result";
import type { AuthErrorKey } from "../core/auth-error";

export interface AuthSubmit {
  pending: boolean;
  error: AuthErrorKey | null;
  /** Ignores a call while one runs. */
  submit: (run: () => Promise<AuthResult<unknown>>) => Promise<void>;
}

export interface AuthSubmitOptions {
  /** Stays pending after a success, because the page navigates. */
  stayPending?: boolean;
}

/** The pending state and the error of one form. */
export function useAuthSubmit({ stayPending = false }: AuthSubmitOptions = {}): AuthSubmit {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  // State changes only with the next render. The ref also stops a second click before it.
  const running = useRef(false);

  // The Back button after Google or GitHub can restore this page as it was, with its buttons disabled.
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent): void {
      if (event.persisted) {
        running.current = false;
        setPending(false);
      }
    }
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  const submit = useCallback(
    async (run: () => Promise<AuthResult<unknown>>): Promise<void> => {
      if (running.current) {
        return;
      }
      running.current = true;
      setPending(true);
      setError(null);
      const result = await run();
      if (result.ok && stayPending) {
        return;
      }
      running.current = false;
      setPending(false);
      setError(result.ok ? null : result.error);
    },
    [stayPending],
  );

  return { pending, error, submit };
}
