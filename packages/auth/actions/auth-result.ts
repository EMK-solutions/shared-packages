import { authErrorKey } from "../core/auth-error";
import type { AuthErrorKey } from "../core/auth-error";

export type AuthResult<T = null> = { ok: true; value: T } | { ok: false; error: AuthErrorKey };

/** The answer of an action for a way to log in that the site does not offer. */
export const METHOD_NOT_OFFERED: AuthResult<never> = { ok: false, error: "methodNotOffered" };

/** Runs one Supabase call. A returned error and a thrown error both become a key, so it never throws. */
export async function toAuthResult<R extends { error: unknown }, T>(
  call: () => Promise<R>,
  readValue: (response: R) => T,
): Promise<AuthResult<T>> {
  try {
    const response = await call();
    return response.error ? { ok: false, error: authErrorKey(response.error) } : { ok: true, value: readValue(response) };
  } catch (error: unknown) {
    return { ok: false, error: authErrorKey(error) };
  }
}

/** The value of an action that only succeeds or fails. */
export function noValue(): null {
  return null;
}
