import type { AuthClient } from "./sign-out";

/** Like the error of auth-js for a call that needs a session. */
const SESSION_MISSING = { name: "AuthSessionMissingError" };

/**
 * Runs only while the stored session belongs to `userId`, else gives `sessionMissing`. Another tab can
 * replace the session while a page is open, and the call would then change the account of the other person.
 */
export async function withSessionOf<T>(
  client: AuthClient,
  userId: string,
  run: () => Promise<T>,
): Promise<T | { error: unknown }> {
  const { data, error } = await client.auth.getSession();
  if (error) {
    return { error };
  }
  return data.session?.user.id === userId ? run() : { error: SESSION_MISSING };
}
