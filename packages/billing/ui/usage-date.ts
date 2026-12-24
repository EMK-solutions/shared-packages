import { useFormatter, useLocale } from "use-intl";

/**
 * Writes a day such as "January 1", with the year when it is not the year of `now`. In UTC in every app, because the
 * months of the credits are in UTC.
 */
export function useUsageDate(now: Date): (time: string) => string {
  const format = useFormatter();
  const locale = useLocale();
  return (time) => {
    const date = new Date(time);
    const year = date.getUTCFullYear() === now.getUTCFullYear() ? undefined : "numeric";
    const text = format.dateTime(date, { day: "numeric", month: "long", year, timeZone: "UTC" });
    // French writes the first day of a month as "1er", and the browser does not.
    return /^fr\b/.test(locale) ? text.replace(/^1\b/, "1er") : text;
  };
}
