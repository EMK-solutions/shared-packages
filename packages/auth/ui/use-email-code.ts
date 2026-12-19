"use client";

import { useState } from "react";
import { useAuthSubmit } from "./use-auth-submit";
import type { AuthResult } from "../actions/auth-result";
import type { AuthActions } from "../actions/create-auth-actions";
import type { AuthErrorKey } from "../core/auth-error";

export interface EmailCode {
  /** The address that got the last code on this page. Null at the address step. */
  sentTo: string | null;
  /** Clock time of the last send, for `ResendEmail`. */
  sentAt: number | null;
  sending: boolean;
  sendError: AuthErrorKey | null;
  /** Ignored while a send runs. */
  send(email: string): void;
  resend(): Promise<AuthResult>;
  /** Records the clock time of a new code that `resend` sent. */
  markSent(at: number): void;
  restart(): void;
}

/** The address step and the code step of a log-in with a code from an email. It never verifies a code. */
export function useEmailCode(actions: Pick<AuthActions, "sendEmailCode">, initialSentTo?: string): EmailCode {
  const [sentTo, setSentTo] = useState<string | null>(initialSentTo ?? null);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const { pending: sending, error: sendError, submit } = useAuthSubmit();

  function send(email: string): void {
    void submit(async () => {
      const result = await actions.sendEmailCode({ email });
      if (result.ok) {
        setSentTo(email);
        setSentAt(Date.now());
      }
      return result;
    });
  }

  async function resend(): Promise<AuthResult> {
    return sentTo === null ? { ok: false, error: "unexpected" } : actions.sendEmailCode({ email: sentTo });
  }

  return { sentTo, sentAt, sending, sendError, send, resend, markSent: setSentAt, restart: () => setSentTo(null) };
}
