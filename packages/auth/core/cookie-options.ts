export interface AuthCookieOptions {
  path: "/";
  sameSite: "lax";
  secure: boolean;
  domain?: string;
}

/** The session cookie settings of every app. Never `httpOnly`: the browser client reads the cookie. */
export function authCookieOptions({ domain, secure }: { domain?: string; secure: boolean }): AuthCookieOptions {
  return { path: "/", sameSite: "lax", secure, ...(domain ? { domain } : {}) };
}
