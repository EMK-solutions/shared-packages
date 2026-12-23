import { callbackUrl } from "../core/auth-urls";
import { offersProvider } from "../core/offered-methods";
import { canDisconnect, hasEmailCode } from "../core/sign-in-identities";
import { METHOD_NOT_OFFERED, noValue, toAuthResult } from "./auth-result";
import { withSessionOf } from "./own-session";
import { signOutOtherDevices } from "./sign-out";
import type { UserIdentity } from "@supabase/supabase-js";
import type { AuthProvider, AuthSiteConfig } from "../core/auth-site-config";
import type { SignInMethod } from "../core/sign-in-identities";
import type { AuthResult } from "./auth-result";
import type { AuthClient } from "./sign-out";

/**
 * What a signed-in person can do with their ways to log in and their sessions. Each action gets the person that the page shows,
 * and gives `sessionMissing` when the session belongs to somebody else. None throws, and none logs its input.
 */
export interface AccountActions {
  listSignInMethods(input: { userId: string }): Promise<AuthResult<SignInMethod[]>>;
  /**
   * Sends the browser to the provider. It returns through the callback page to `next`. A provider that the site does not
   * offer gives `methodNotOffered`.
   */
  connectProvider(input: { userId: string; provider: AuthProvider; next: string }): Promise<AuthResult>;
  /**
   * Reads the list again first, and refuses with `lastSignInMethod`. Then refreshes the session, because the
   * email can change. A method that is gone already counts as success. Two tabs do it one after the other, so
   * they cannot remove every method. Two devices still can: Supabase keeps only the last identity of any kind.
   */
  disconnectProvider(input: { userId: string; identityId: string }): Promise<AuthResult>;
  /** Ends every other session. This device stays signed in. */
  signOutOtherDevices(input: { userId: string }): Promise<AuthResult>;
}

/** The answer of Supabase for the last identity. Our own rule is stricter: see `canDisconnect`. */
const LAST_METHOD = { code: "single_identity_not_deletable" };

/** A tab that gets no answer from the server does not block the others for longer than this. */
const DISCONNECT_WAIT_MS = 10_000;

/** One disconnect at a time in this browser. A browser without Web Locks runs it at once. */
function oneAtATime<T>(run: () => Promise<T>): Promise<T> {
  if (typeof navigator === "undefined" || !navigator.locks) {
    return run();
  }
  const signal = AbortSignal.timeout(DISCONNECT_WAIT_MS);
  return navigator.locks.request("emk-auth-disconnect", { signal }, run) as Promise<T>;
}

function toSignInMethod({ identity_id, provider, identity_data }: UserIdentity): SignInMethod {
  const email: unknown = identity_data?.email;
  return { identityId: identity_id, provider, email: typeof email === "string" && email !== "" ? email : null };
}

/** `getClient` runs only when an action runs, as in `createAuthActions`. */
export function createAccountActions(getClient: () => AuthClient, config: AuthSiteConfig): AccountActions {
  async function disconnect({ auth }: AuthClient, identityId: string): Promise<{ error: unknown }> {
    const { data, error } = await auth.getUserIdentities();
    if (error) {
      return { error };
    }
    const identity = data.identities.find((candidate) => candidate.identity_id === identityId);
    if (identity) {
      // Codes go to the address of the account. `withSessionOf` has checked that the session is the person's.
      const { data: stored } = await auth.getSession();
      const user = stored.session?.user;
      const emailCode = hasEmailCode(config, user?.email ?? null, Boolean(user?.email_confirmed_at));
      if (!canDisconnect(data.identities.map(toSignInMethod), identityId, config, emailCode)) {
        return { error: LAST_METHOD };
      }
      const unlinked = await auth.unlinkIdentity(identity);
      if (unlinked.error) {
        return unlinked;
      }
    }
    // The method is gone, whatever this says. The next refresh of the session brings the email too.
    await auth.refreshSession().catch(noValue);
    return { error: null };
  }

  return {
    listSignInMethods: ({ userId }) =>
      toAuthResult(
        async () => {
          const client = getClient();
          return withSessionOf(client, userId, () => client.auth.getUserIdentities());
        },
        (response) => ("data" in response ? (response.data?.identities ?? []).map(toSignInMethod) : []),
      ),

    connectProvider: async ({ userId, provider, next }) => {
      if (!offersProvider(provider, config)) {
        return METHOD_NOT_OFFERED;
      }
      return toAuthResult(async () => {
        const client = getClient();
        return withSessionOf(client, userId, () =>
          client.auth.linkIdentity({ provider, options: { redirectTo: callbackUrl(next, config) } }),
        );
      }, noValue);
    },

    disconnectProvider: ({ userId, identityId }) =>
      toAuthResult(async () => {
        const client = getClient();
        return oneAtATime(() => withSessionOf(client, userId, () => disconnect(client, identityId)));
      }, noValue),

    signOutOtherDevices: async ({ userId }) => {
      try {
        return await signOutOtherDevices(getClient(), userId);
      } catch {
        return { ok: false, error: "unexpected" };
      }
    },
  };
}
