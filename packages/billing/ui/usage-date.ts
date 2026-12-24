import type { useFormatter } from "use-intl";

/** A day such as "January 1". In UTC in every app, because the months of the credits are in UTC. */
export function formatUsageDate(format: ReturnType<typeof useFormatter>, time: string): string {
  return format.dateTime(new Date(time), { day: "numeric", month: "long", timeZone: "UTC" });
}
