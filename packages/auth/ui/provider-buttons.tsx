"use client";

import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { PROVIDER_ICONS } from "./provider-icons";
import type { AuthProvider } from "../core/auth-site-config";

export interface ProviderButtonsProps {
  providers: readonly AuthProvider[];
  disabled: boolean;
  onSelect: (provider: AuthProvider) => void;
}

/** One button per provider, in the given order. It shows the name; screen readers hear the whole action. */
export function ProviderButtons({ providers, disabled, onSelect }: ProviderButtonsProps): React.JSX.Element {
  const t = useTranslations("auth.logIn");
  return (
    <>
      {providers.map((provider) => {
        const Icon = PROVIDER_ICONS[provider];
        return (
          <Button
            key={provider}
            type="button"
            variant="outline"
            className="w-full"
            disabled={disabled}
            aria-label={t(provider)}
            onClick={() => onSelect(provider)}
          >
            <Icon />
            {t(`${provider}Button`)}
          </Button>
        );
      })}
    </>
  );
}
