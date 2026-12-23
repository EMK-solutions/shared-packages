"use client";

import { createAuthActions } from "@emk/auth/actions/create-auth-actions";
import { createAuthBrowserClient } from "@emk/auth/browser/create-auth-browser-client";
import { authMessagesFor } from "@emk/auth/messages";
import { LogInForm } from "@emk/auth/ui/log-in-form";
import { IntlProvider } from "use-intl";
import { SITE_CONFIG } from "./site-config";

// No Supabase answers at this address, so sending a code shows an error.
const actions = createAuthActions(
  () => createAuthBrowserClient({ url: "https://supabase.invalid", publishableKey: "no-key" }),
  SITE_CONFIG,
);

export function SignIn(): React.JSX.Element {
  return (
    <IntlProvider locale="en" messages={{ auth: authMessagesFor("en") }} timeZone="UTC">
      <LogInForm
        actions={actions}
        config={SITE_CONFIG}
        next={null}
        onSignedIn={() => window.location.assign(SITE_CONFIG.landingUrl)}
        startWithEmail
      />
    </IntlProvider>
  );
}
