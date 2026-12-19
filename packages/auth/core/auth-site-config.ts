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
  providers: readonly AuthProvider[];
  /** Shows the log-in with a code from an email. Off hides it. */
  emailSignIn: boolean;
  /**
   * The sign-up switch, for sign-up by code later (P7.1). No sign-up page exists now, so the log-in card shows no
   * sign-up link either way.
   */
  signUpEnabled: boolean;
  /** Where sign-in ends without a valid return address: a path or an absolute URL. */
  landingUrl: string;
  paths: AuthPaths;
}
