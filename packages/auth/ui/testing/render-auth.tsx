import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { IntlProvider } from "use-intl";
import { vi } from "vitest";
import { authMessages } from "../../messages";
import type { RenderResult } from "@testing-library/react";
import type { Mocked } from "vitest";
import type { AuthActions } from "../../actions/create-auth-actions";
import type { AuthSiteConfig } from "../../core/auth-site-config";

export const TEST_CONFIG: AuthSiteConfig = {
  siteUrl: "https://site.example",
  allowedReturnOrigins: ["https://app.example"],
  providers: ["google", "github"],
  emailSignIn: true,
  signUpEnabled: false,
  landingUrl: "https://app.example/en",
  paths: {
    login: "/en/auth/login",
    signUp: "/en/auth/sign-up",
    forgotPassword: "/en/auth/forgot-password",
    updatePassword: "/en/auth/update-password",
    confirm: "/en/auth/confirm",
    callback: "/auth/callback",
    error: "/en/auth/error",
  },
};

/** Actions that succeed. Override one to make it fail. */
export function fakeAuthActions(): Mocked<AuthActions> {
  const succeed = async (): Promise<{ ok: true; value: null }> => ({ ok: true, value: null });
  return {
    signInWithPassword: vi.fn<AuthActions["signInWithPassword"]>(succeed),
    signInWithProvider: vi.fn<AuthActions["signInWithProvider"]>(succeed),
    exchangeCode: vi.fn<AuthActions["exchangeCode"]>(succeed),
    signUp: vi.fn<AuthActions["signUp"]>(async () => ({ ok: true, value: { signedIn: false } })),
    resendConfirmation: vi.fn<AuthActions["resendConfirmation"]>(succeed),
    requestPasswordReset: vi.fn<AuthActions["requestPasswordReset"]>(succeed),
    confirmEmailLink: vi.fn<AuthActions["confirmEmailLink"]>(succeed),
    updatePassword: vi.fn<AuthActions["updatePassword"]>(succeed),
    signOut: vi.fn<AuthActions["signOut"]>(succeed),
  };
}

/** Renders with the real texts. A missing text throws, so a test fails on it. */
export function renderAuth(ui: ReactElement, locale: "en" | "fr" = "en"): RenderResult {
  return render(
    <IntlProvider
      locale={locale}
      messages={{ auth: authMessages[locale] }}
      timeZone="UTC"
      onError={(error) => {
        throw error;
      }}
    >
      {ui}
    </IntlProvider>,
  );
}
