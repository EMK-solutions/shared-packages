# @emk/auth

Sign-in with [Supabase](https://supabase.com/docs/guides/auth) for React apps: Google, GitHub and a code by email. It has the logic, the forms, and their texts in English and French. It works with any framework and router.

There is no password. A site decides whether a code from an email may create an account (`signUpEnabled`).

## Install

```bash
pnpm add \
  https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.0/emk-ui-kit-0.1.0.tgz \
  https://github.com/EMK-solutions/shared-packages/releases/download/auth-v0.2.0/emk-auth-0.2.0.tgz \
  react react-dom use-intl @supabase/supabase-js
```

Only the forms need `@emk/ui-kit`. An app with its own forms leaves it out.

An app with the forms imports both stylesheets after Tailwind CSS 4:

```css
@import "tailwindcss";
@import "@emk/ui-kit/theme.css";
@import "@emk/auth/styles.css";
```

## Entry points

| Import | Holds |
|---|---|
| `@emk/auth/core/*` | `AuthSiteConfig`, the check of return addresses, the sign-in addresses, email links, error keys |
| `@emk/auth/actions/*` | `createAuthActions` to sign in and out, `createAccountActions` for a signed-in person |
| `@emk/auth/browser/*` | `createAuthBrowserClient`, the Supabase client of the page |
| `@emk/auth/server/*` | `createAuthServerClient`, the Supabase client of one request, and `callbackRedirect` for the callback page |
| `@emk/auth/messages` | `authMessagesFor(locale)`, the texts of the forms |
| `@emk/auth/ui/*` | `LogInForm` and the panels for email links, errors and a signed-in person |

## Example

```ts
// site-config.ts
import type { AuthSiteConfig } from "@emk/auth/core/auth-site-config";

export const SITE_CONFIG: AuthSiteConfig = {
  siteUrl: "https://www.example.com",
  allowedReturnOrigins: ["https://app.example.com"],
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
```

```tsx
// log-in.tsx
"use client";

import { createAuthActions } from "@emk/auth/actions/create-auth-actions";
import { createAuthBrowserClient } from "@emk/auth/browser/create-auth-browser-client";
import { returnAddress } from "@emk/auth/core/auth-urls";
import { authMessagesFor } from "@emk/auth/messages";
import { LogInForm } from "@emk/auth/ui/log-in-form";
import { IntlProvider } from "use-intl";
import { SITE_CONFIG } from "./site-config";

export interface LogInProps {
  supabaseUrl: string;
  publishableKey: string;
  /** The `next` value from the address of the page. */
  next: string | null;
}

export function LogIn({ supabaseUrl, publishableKey, next }: LogInProps): React.JSX.Element {
  const actions = createAuthActions(() => createAuthBrowserClient({ url: supabaseUrl, publishableKey }), SITE_CONFIG);
  return (
    <IntlProvider locale="en" messages={{ auth: authMessagesFor("en") }} timeZone="UTC">
      <LogInForm
        actions={actions}
        config={SITE_CONFIG}
        next={next}
        onSignedIn={() => window.location.assign(returnAddress(next, SITE_CONFIG))}
      />
    </IntlProvider>
  );
}
```

The app adds the page at `paths.callback`, where Google and GitHub send the browser back to. On a server, `callbackRedirect` does its work:

```ts
// app/auth/callback/route.ts of a Next.js app
import { callbackRedirect } from "@emk/auth/server/callback-redirect";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "./create-client"; // calls createAuthServerClient with `cookies()`
import { SITE_CONFIG } from "./site-config";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const client = await createClient();
  const target = await callbackRedirect({
    query: request.nextUrl.searchParams,
    config: SITE_CONFIG,
    exchangeCode: (code) => client.auth.exchangeCodeForSession(code),
    onFailure: (failure) => console.error("The code was not exchanged", failure),
  });
  return NextResponse.redirect(target);
}
```

The exchange writes the session cookies with `setAll`. They must be on this answer. Next.js adds what `cookies()` got. In another framework, put them in the headers: `new Response(null, { status: 302, headers })`. `Response.redirect()` takes no cookies.

In the browser, the page calls the action `exchangeCode` with the code from the address, and then opens the return address.

## What the app must do

- **Check every return address.** `next` comes from the address of the page, so anybody can write it. Pass it through `returnAddress(next, config)` before a redirect. It allows paths of the site and the origins in `allowedReturnOrigins`, and gives `landingUrl` for everything else.
- **Name the sign-in methods.** The forms show, and the actions accept, only what `providers` and `emailSignIn` in `AuthSiteConfig` name.
- **Lock the methods in Supabase too.** The actions run in the browser, so their check protects only against a mistake. The settings of the Supabase project are the lock: turn off each provider, email log-in and sign-up that the app does not offer, and list the redirect addresses.
- **Decide about sign-up in both places.** `signUpEnabled` and "Allow new users to sign up" of the Supabase project say the same. To close sign-up, turn off both: when only the project refuses new accounts, the form says that it sent a code to everybody, but a known address that asks twice in a minute sees the email limit.
- **Write two email templates for sign-up.** A new address gets the "Confirm signup" email, a known one the "Magic link or OTP" email. Both show the code, `{{ .Token }}`. Keep "Confirm email" of the project on: without it, an address counts as confirmed before anybody typed a code.
- **Name the session cookie when sites share a host.** Cookies ignore the port, so two local apps can overwrite each other's session. Pass the same `cookieName` to `createAuthBrowserClient` and `createAuthServerClient`. A new name on a live site logs everybody out.
- **Protect an open sign-up against bots.** Everybody can then make the project send emails. Set the limits of the Supabase project, and use the bot check:
  1. Create a Cloudflare Turnstile widget for the host of the site.
  2. Set `botCheck: { provider: "turnstile", siteKey: "..." }` in `AuthSiteConfig`. The site key is public.
  3. Release the app. Then turn on "Enable Captcha protection" of the Supabase project, with the secret key. In the other order, no code goes out until the app is released.

  A site with a Content Security Policy allows `https://challenges.cloudflare.com` in `script-src` and `frame-src`. The check covers codes by email. Supabase asks for no token when a code is typed or when Google or GitHub starts.

The forms say how long a code works: 10 minutes. Set "Email OTP Expiration" of the Supabase project to the same time.

## Licence

MIT
