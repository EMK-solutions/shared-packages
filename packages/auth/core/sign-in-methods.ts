import type { AuthProvider } from "./auth-site-config";

// All sites use one Supabase project, and a sign-in method is on or off for the whole project.

/** The order is the order of the buttons. */
export const SIGN_IN_PROVIDERS: readonly AuthProvider[] = ["google", "github"];

/** Turns the log-in with email codes off on every site. Google and GitHub stay. */
export const EMAIL_SIGN_IN: boolean = true;
