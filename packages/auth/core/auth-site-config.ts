export type AuthProvider = "google" | "github";

/** Same-site paths, already localized. */
export interface AuthPaths {
  login: string;
  signUp: string;
  forgotPassword: string;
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
  /** Shows email and password sign-in. Off hides every password form and link, and refuses password links. */
  emailSignIn: boolean;
  signUpEnabled: boolean;
  /** Where sign-in ends without a valid return address: a path or an absolute URL. */
  landingUrl: string;
  paths: AuthPaths;
}
