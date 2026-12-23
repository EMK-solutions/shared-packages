import type { AuthSiteConfig } from "@emk/auth/core/auth-site-config";

export const SITE_CONFIG: AuthSiteConfig = {
  siteUrl: "https://site.example",
  allowedReturnOrigins: ["https://app.example"],
  providers: ["google", "github"],
  emailSignIn: true,
  signUpEnabled: false,
  landingUrl: "/",
  paths: {
    login: "/auth/login",
    updatePassword: "/auth/update-password",
    confirm: "/auth/confirm",
    callback: "/auth/callback",
    error: "/auth/error",
  },
};
