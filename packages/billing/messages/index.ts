import en from "./en.json";
import fr from "./fr.json";

export type UsageMessages = typeof en;

/** The texts of the panel and the notice. An app provides them under the `usage` namespace. */
export const usageMessages: Record<"en" | "fr", UsageMessages> = { en, fr };

/** English for an unknown locale. */
export function usageMessagesFor(locale: string): UsageMessages {
  return locale === "fr" ? usageMessages.fr : usageMessages.en;
}
