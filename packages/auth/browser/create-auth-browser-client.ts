import { createBrowserClient } from "@supabase/ssr";
import { authCookieOptions } from "../core/cookie-options";
import { removeSessionCookies, sessionCookieName, storedUserId } from "./session-cookies";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AuthBrowserClientOptions {
  url: string;
  publishableKey: string;
  cookieDomain?: string;
  /**
   * The name of the session cookie. By default it comes from the host of the project address. Cookies ignore the port,
   * so two sites on one host with two local projects need two names. Give both clients the same one.
   */
  cookieName?: string;
}

export interface LocalSignOut {
  /**
   * Call it before `auth.signOut`, and the function it returns at the end. That one removes the session from
   * this device when auth-js did not, without the network, and tells the other tabs. A late answer does not
   * bring the session back.
   */
  startLocalSignOut(): () => void;
  /**
   * Removes the session of a person whose account is gone, without the network, and tells the other tabs. The
   * server has no session to end any more. The session of somebody else who has signed in since stays.
   */
  removeSessionOf(userId: string): Promise<void>;
  /** The person of the stored session, without the network. An expired session counts too. Null without one. */
  readStoredUserId(): Promise<string | null>;
}

export type AuthBrowserClient = SupabaseClient & LocalSignOut;

/** auth-js sends none of these for a session that has ended: it drops a late refresh without an event. */
const NEW_SESSION_EVENTS: ReadonlySet<string> = new Set(["SIGNED_IN", "PASSWORD_RECOVERY", "TOKEN_REFRESHED"]);

/** Sends the message that auth-js itself sends to the tabs of this site after a sign-out. This tab gets it too. */
function announceSignedOut(channelName: string): void {
  if (typeof BroadcastChannel === "undefined") {
    return;
  }
  const channel = new BroadcastChannel(channelName);
  channel.postMessage({ event: "SIGNED_OUT", session: null });
  channel.close();
}

/**
 * The one browser client of a page: later calls return the first client.
 * It never signs in from a URL by itself. A page reads the link and calls an action.
 */
export function createAuthBrowserClient(options: AuthBrowserClientOptions): AuthBrowserClient {
  const { url, publishableKey, cookieDomain, cookieName } = options;
  if (!url || !publishableKey) {
    throw new Error("Missing Supabase settings: createAuthBrowserClient needs the project URL and the publishable key.");
  }
  const secure = typeof window !== "undefined" && window.location.protocol === "https:";
  const cookieOptions = authCookieOptions({ domain: cookieDomain, secure });
  const client = createBrowserClient(url, publishableKey, {
    cookieOptions: { ...cookieOptions, ...(cookieName ? { name: cookieName } : {}) },
    isSingleton: true,
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  const sessionName = cookieName || sessionCookieName(url);
  let stopWatching = (): void => undefined;

  function dropSession(): void {
    if (removeSessionCookies(sessionName, cookieOptions)) {
      announceSignedOut(sessionName);
    }
  }

  function startLocalSignOut(): () => void {
    stopWatching();
    let removedByAuthJs = false;
    let signedOut = false;
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        removedByAuthJs = true;
        signedOut = true;
      } else if (NEW_SESSION_EVENTS.has(event)) {
        signedOut = false;
      } else if (event === "USER_UPDATED" && signedOut) {
        // A late answer to `updateUser` wrote the old session back. auth-js checks for that only in a refresh.
        dropSession();
      }
    });
    stopWatching = () => data.subscription.unsubscribe();

    return () => {
      // What is stored after auth-js removed the session belongs to a sign-in that started later, in another tab.
      if (!removedByAuthJs) {
        dropSession();
        signedOut = true;
      }
    };
  }

  async function removeSessionOf(userId: string): Promise<void> {
    if ((await storedUserId(sessionName)) === userId) {
      dropSession();
    }
  }

  return Object.assign(client, {
    startLocalSignOut,
    removeSessionOf,
    readStoredUserId: () => storedUserId(sessionName),
  });
}
