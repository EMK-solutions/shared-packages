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
   * The sign-up switch, for sign-up by code later. No sign-up page exists now, so the log-in card shows no
   * sign-up link either way.
   */
  signUpEnabled: boolean;
  /** Where sign-in ends without a valid return address: a path or an absolute URL. */
  landingUrl: string;
  paths: AuthPaths;
}
