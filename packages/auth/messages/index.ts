import en from "./en.json";
import fr from "./fr.json";

export type AuthMessages = typeof en;

/** The texts of the sign-in forms. A host provides them under the `auth` namespace. */
export const authMessages: Record<"en" | "fr", AuthMessages> = { en, fr };

/** English for an unknown locale. */
export function authMessagesFor(locale: string): AuthMessages {
  return locale === "fr" ? authMessages.fr : authMessages.en;
}
