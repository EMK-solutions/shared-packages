import { combineChunks, parseCookieHeader, serializeCookieHeader, stringFromBase64URL } from "@supabase/ssr";
import type { AuthCookieOptions } from "../core/cookie-options";

/** Both the cookie and the cross-tab channel of auth-js have this name. supabase-js derives it the same way, and keeps it private. */
export function sessionCookieName(projectUrl: string): string {
  return `sb-${new URL(projectUrl).hostname.split(".")[0]}-auth-token`;
}

/** What auth-js puts after the name: the code verifier of a sign-in that did not finish, or their index. Then a chunk number. */
const OWN_SUFFIX = /^(?:(?:-flow-[\w-]{8,64}|-flows)?-code-verifier)?(?:\.\d+)?$/;

/** The name of another site may start with this one, so only the endings of auth-js count. */
function belongsToSession(cookieName: string, sessionName: string): boolean {
  return cookieName.startsWith(sessionName) && OWN_SUFFIX.test(cookieName.slice(sessionName.length));
}

const BASE64 = "base64-";

/** The person of the stored session, also of an expired one. Null when there is none, or when it cannot be read. */
export async function storedUserId(sessionName: string): Promise<string | null> {
  const cookies = parseCookieHeader(document.cookie);
  const value = await combineChunks(sessionName, (name) => cookies.find((cookie) => cookie.name === name)?.value);
  if (!value) {
    return null;
  }
  try {
    const text = value.startsWith(BASE64) ? stringFromBase64URL(value.slice(BASE64.length)) : value;
    const session = JSON.parse(text) as { user?: { id?: unknown } } | null;
    return typeof session?.user?.id === "string" ? session.user.id : null;
  } catch {
    return null;
  }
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
