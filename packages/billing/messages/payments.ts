import en from "./payments-en.json";
import fr from "./payments-fr.json";

export type PaymentMessages = typeof en;

/** The texts of the plan cards and the subscription. An app provides them under the `payments` namespace. */
export const paymentMessages: Record<"en" | "fr", PaymentMessages> = { en, fr };

/** English for an unknown locale. */
export function paymentMessagesFor(locale: string): PaymentMessages {
  return locale === "fr" ? paymentMessages.fr : paymentMessages.en;
}
