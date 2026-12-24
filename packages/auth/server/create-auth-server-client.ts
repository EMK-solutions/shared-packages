import { createServerClient } from "@supabase/ssr";
import { authCookieOptions } from "../core/cookie-options";
import type { CookieMethodsServer } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AuthServerClientOptions {
  url: string;
  publishableKey: string;
  cookieDomain?: string;
  /** The same as in the browser client. */
  cookieName?: string;
  /** True when the browser reached the site over HTTPS. See `isSecureRequest`. */
  secure: boolean;
  cookies: CookieMethodsServer;
}

/** Create a new client for each request. Never keep one in a global variable. */
export function createAuthServerClient(options: AuthServerClientOptions): SupabaseClient {
  return createServerClient(options.url, options.publishableKey, {
    cookieOptions: {
      ...authCookieOptions({ domain: options.cookieDomain, secure: options.secure }),
      ...(options.cookieName ? { name: options.cookieName } : {}),
    },
    cookies: options.cookies,
  });
}
