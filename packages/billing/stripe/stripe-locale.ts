/** The languages of the payment page and the portal. */
const LOCALES = new Set(
  ("bg cs da de el en en-GB es es-419 et fi fil fr fr-CA hr hu id it ja ko lt lv ms mt nb nl pl pt pt-BR ro ru sk sl sv th tr vi " +
    "zh zh-HK zh-TW").split(" "),
);

/** The language, else its first part, else the one of the browser. Stripe refuses a language that it does not know. */
export function stripeLocale(locale: string): string {
  const [language] = locale.split("-");
  return [locale, language].find((candidate) => LOCALES.has(candidate)) ?? "auto";
}
