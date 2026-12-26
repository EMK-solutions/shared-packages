# Changelog

## 0.2.1

A bot check before a code goes out.

- `botCheck` in `AuthSiteConfig` switches on Cloudflare Turnstile. Each code, also a new one, gets its own check. Most people see nothing of it. Without `botCheck` nothing changes
- `sendEmailCode` takes `captchaToken`
- New error key and text: `botCheckFailed`

## 0.2.0

Sign-up by email code.

- **Breaking:** `signUpEnabled` in `AuthSiteConfig` has an effect. When it is on, a code goes to every address and creates the account of a new one, and the log-in card says so. Before, the switch did nothing. A site that has it on and does not want new accounts turns it off
- While sign-up is on, the form shows the limit of emails. It tells nothing about an address then
- `cookieName` for both client factories, for two sites on one host
- `@emk/auth/server/callback-redirect` does what the callback page needs
- Removing a session leaves the session of another site on the host alone, also when its cookie name starts with this one
- New texts: `logIn.titleWithSignUp`, `logIn.chooseWithSignUp`, `code.sentWithSignUp`, `code.resentWithSignUp`

## 0.1.0

First release
