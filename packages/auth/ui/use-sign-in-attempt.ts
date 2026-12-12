"use client";

import { useState } from "react";
import { useAuthSubmit } from "./use-auth-submit";
import type { AuthResult } from "../actions/auth-result";
import type { AuthActions } from "../actions/create-auth-actions";
import type { AuthErrorKey } from "../core/auth-error";
import type { AuthProvider } from "../core/auth-site-config";

export interface SignInAttempt {
  /** One attempt at a time, by a provider or by email. */
  pending: boolean;
  providerError: AuthErrorKey | null;
  emailError: AuthErrorKey | null;
  continueWith: (provider: AuthProvider) => void;
  submitEmail: (run: () => Promise<AuthResult<unknown>>) => void;
}

/** The state that the provider buttons and the email form of one card share. It keeps each error where the person acted. */
export function useSignInAttempt(actions: AuthActions, next: string | null): SignInAttempt {
  const { pending, error, submit } = useAuthSubmit({ stayPending: true });
  const [byProvider, setByProvider] = useState(false);

  function continueWith(provider: AuthProvider): void {
    void submit(() => {
      setByProvider(true);
      return actions.signInWithProvider({ provider, next });
    });
  }

  function submitEmail(run: () => Promise<AuthResult<unknown>>): void {
    void submit(() => {
      setByProvider(false);
      return run();
    });
  }

  return {
    pending,
    providerError: byProvider ? error : null,
    emailError: byProvider ? null : error,
    continueWith,
    submitEmail,
  };
}
