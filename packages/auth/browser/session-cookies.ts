import { parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import type { AuthCookieOptions } from "../core/cookie-options";

/** Both the cookie and the cross-tab channel of auth-js have this name. supabase-js derives it the same way, and keeps it private. */
export function sessionCookieName(projectUrl: string): string {
  return `sb-${new URL(projectUrl).hostname.split(".")[0]}-auth-token`;
}

/** The session, its `.0`, `.1` chunks, and the `-…code-verifier` cookies of sign-ins that did not finish. */
function belongsToSession(cookieName: string, sessionName: string): boolean {
  return cookieName === sessionName || cookieName.startsWith(`${sessionName}.`) || cookieName.startsWith(`${sessionName}-`);
}

/** Removes the session from this browser without asking auth-js or the server. False when there was none. */
export function removeSessionCookies(sessionName: string, options: AuthCookieOptions): boolean {
  const names = parseCookieHeader(document.cookie)
    .map(({ name }) => name)
    .filter((name) => belongsToSession(name, sessionName));
  // A cookie from before the shared domain belongs to this host only, so it needs its own removal.
  const { domain: _domain, ...hostOnly } = options;
  for (const name of names) {
    document.cookie = serializeCookieHeader(name, "", { ...hostOnly, maxAge: 0 });
    document.cookie = serializeCookieHeader(name, "", { ...options, maxAge: 0 });
  }
  return names.length > 0;
}
