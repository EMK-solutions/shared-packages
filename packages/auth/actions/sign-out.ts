import { noValue, toAuthResult } from "./auth-result";
import { withSessionOf } from "./own-session";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LocalSignOut } from "../browser/create-auth-browser-client";
import type { AuthResult } from "./auth-result";

/** A client from `createAuthBrowserClient`. */
export type AuthClient = Pick<SupabaseClient, "auth"> & LocalSignOut;
export type SignOutScope = "local" | "others" | "global";

/** How long a sign-out waits for the server. A slow network gets time, a dead one does not hold the person. */
export const SIGN_OUT_LIMIT_MS = 5000;

/** Waits for the server within the limit. No answer until then is `network`. */
async function withinLimit(answer: Promise<AuthResult>): Promise<AuthResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<AuthResult>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, error: "network" }), SIGN_OUT_LIMIT_MS);
  });
  const result = await Promise.race([answer, limit]);
  clearTimeout(timer);
  return result;
}

/**
 * Signs out of this device by default, and of no other device. Supabase itself defaults to all devices.
 * After `local` the session is gone from this device, whatever the result says. Supabase alone does not
 * promise that: it first refreshes a token that is about to expire, and keeps the session until the server
 * answers. An answer that comes later does not bring the session back, because auth-js drops a refreshed
 * session when the stored one is gone. A sign-in that another tab starts after auth-js removed the session stays.
 *
 * Wait for this promise before you leave the page. Supabase announces `SIGNED_OUT` before it tells the server,
 * and a page change stops that call. The result is `network` when the server does not answer within the limit.
 * The session can then still be valid on the server.
 */
export async function signOut(client: AuthClient, scope: SignOutScope = "local"): Promise<AuthResult> {
  const endLocalSignOut = scope === "local" ? client.startLocalSignOut() : undefined;
  const result = await withinLimit(toAuthResult(() => client.auth.signOut({ scope }), noValue));
  endLocalSignOut?.();
  return result;
}

/** Ends the sessions of `userId` on every other device. Gives `sessionMissing` when somebody else is signed in here. */
export function signOutOtherDevices(client: AuthClient, userId: string): Promise<AuthResult> {
  return withinLimit(
    toAuthResult(() => withSessionOf(client, userId, () => client.auth.signOut({ scope: "others" })), noValue),
  );
}
