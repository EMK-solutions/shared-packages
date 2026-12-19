import type { AuthProvider, AuthSiteConfig } from "./auth-site-config";

/** One way to log in to an account. Supabase calls it an identity. */
export interface SignInMethod {
  identityId: string;
  /** "google", "github", "email" (an old email and password identity), or a provider that this site does not offer. */
  provider: string;
  /** The address of the account at the provider. */
  email: string | null;
}

function isConfigured(provider: string, config: Pick<AuthSiteConfig, "providers">): boolean {
  return config.providers.some((configured) => configured === provider);
}

/**
 * True when email sign-in is on and the account has a confirmed address. Codes go to the address of the account, not to an
 * identity, and Supabase sends none to an unconfirmed address while sign-up is off.
 */
export function hasEmailCode(
  config: Pick<AuthSiteConfig, "emailSignIn">,
  accountEmail: string | null,
  emailConfirmed: boolean,
): boolean {
  return config.emailSignIn && emailConfirmed && accountEmail !== null && accountEmail.trim() !== "";
}

/**
 * True when the method is a configured provider, another identity of any provider remains (Supabase keeps the last one),
 * and another usable way remains: another configured provider, or `emailCode`.
 */
export function canDisconnect(
  methods: readonly SignInMethod[],
  identityId: string,
  config: Pick<AuthSiteConfig, "providers">,
  emailCode: boolean,
): boolean {
  const method = methods.find((candidate) => candidate.identityId === identityId);
  if (!method || !isConfigured(method.provider, config)) {
    return false;
  }
  const others = methods.filter((other) => other.identityId !== identityId);
  return others.length > 0 && (emailCode || others.some((other) => isConfigured(other.provider, config)));
}

/** Configured providers without a method, in the order of the config. */
export function connectableProviders(
  methods: readonly SignInMethod[],
  config: Pick<AuthSiteConfig, "providers">,
): AuthProvider[] {
  return config.providers.filter((provider) => !methods.some((method) => method.provider === provider));
}
