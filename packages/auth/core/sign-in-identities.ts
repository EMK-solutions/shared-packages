import type { AuthProvider, AuthSiteConfig } from "./auth-site-config";

/** One way to log in to an account. Supabase calls it an identity. */
export interface SignInMethod {
  identityId: string;
  /** "google", "github", "email", or a provider that this site does not offer. */
  provider: string;
  /** The address of the account at the provider. */
  email: string | null;
}

function isUsable(method: SignInMethod, config: Pick<AuthSiteConfig, "providers" | "emailSignIn">): boolean {
  return method.provider === "email"
    ? config.emailSignIn
    : config.providers.some((provider) => provider === method.provider);
}

/**
 * True when the method is a configured provider and another usable method remains. `email` is usable only
 * while `emailSignIn` is on. Supabase keeps only the last identity, also one whose button is hidden here.
 */
export function canDisconnect(
  methods: readonly SignInMethod[],
  identityId: string,
  config: Pick<AuthSiteConfig, "providers" | "emailSignIn">,
): boolean {
  const method = methods.find((candidate) => candidate.identityId === identityId);
  if (!method || !config.providers.some((provider) => provider === method.provider)) {
    return false;
  }
  return methods.some((other) => other.identityId !== identityId && isUsable(other, config));
}

/** Configured providers without a method, in the order of the config. */
export function connectableProviders(
  methods: readonly SignInMethod[],
  config: Pick<AuthSiteConfig, "providers">,
): AuthProvider[] {
  return config.providers.filter((provider) => !methods.some((method) => method.provider === provider));
}
