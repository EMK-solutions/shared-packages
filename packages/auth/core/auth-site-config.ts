export type AuthProvider = "google" | "github";

/** Same-site paths, already localized. */
export interface AuthPaths {
  login: string;
  /**
   * The retired new-password page. It only explains that passwords are gone. It stays, because an older email
   * still leads to it, and `linkTypeOfNext` recognizes an old password link by it.
   */
  updatePassword: string;
  confirm: string;
  callback: string;
  error: string;
}

/** Cloudflare Turnstile. The site key is public. The secret key belongs only in the settings of the Supabase project. */
export interface BotCheckConfig {
  provider: "turnstile";
  siteKey: string;
}

export interface AuthSiteConfig {
  /** Origin of this site, without a trailing slash. */
  siteUrl: string;
  allowedReturnOrigins: readonly string[];
  /**
   * The providers this site offers, in the order of their buttons. The actions refuse any other one. The real lock is in
   * the settings of the Supabase project.
   */
  providers: readonly AuthProvider[];
  /**
   * The log-in with a code from an email. Off hides it, and the actions refuse to send or check a code. The real lock is
   * in the settings of the Supabase project.
   */
  emailSignIn: boolean;
  /**
   * On: a code goes to every address, and the first one creates the account. The log-in card says so, and there is
   * no separate sign-up page. Off: a code never creates an account. The real lock is "Allow new users to sign up" of
   * the Supabase project, which also decides about Google and GitHub, so set both the same way.
   */
  signUpEnabled: boolean;
  /**
   * The check that a person asks for a code, before each code. Left out: no check. The real lock is "Enable Captcha
   * protection" of the Supabase project. When only the project has it on, no code goes out.
   */
  botCheck?: BotCheckConfig;
  /** Where sign-in ends without a valid return address: a path or an absolute URL. */
  landingUrl: string;
  paths: AuthPaths;
}
