import type { AuthSiteConfig } from "./auth-site-config";

/** True when the site offers this provider. `provider` can be any text, such as an identity of another site. */
export function offersProvider(provider: string, config: Pick<AuthSiteConfig, "providers">): boolean {
  return config.providers.some((offered) => offered === provider);
}
