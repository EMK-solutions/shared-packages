/** The time in UTC as 14 digits, as in the names of Supabase migrations. */
function toVersion(time: Date): string {
  return time.toISOString().slice(0, 19).replace(/\D/g, "");
}

/** The time of a version, or null when it is no real time of 14 digits. */
function toTime(version: string): Date | null {
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(version);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const time = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  // Some impossible times, such as 30 February, become another day.
  return !Number.isNaN(time.getTime()) && toVersion(time) === version ? time : null;
}

/**
 * Versions for new migrations, one second apart: from now on, or after the newest migration when that is
 * not in the past. Supabase does not apply a migration that is older than the last applied one.
 */
export function nextVersions(existing: readonly string[], count: number, now: Date): string[] {
  // Compared as text, as Supabase does.
  const newest = existing.reduce((latest, version) => (version > latest ? version : latest), "");
  let start = now.getTime();
  if (newest >= toVersion(now)) {
    const newestTime = toTime(newest);
    if (!newestTime) {
      throw new Error(
        `The newest migration has the version "${newest}", which is no valid time (YYYYMMDDHHMMSS). No later version can be made.`,
      );
    }
    start = newestTime.getTime() + 1000;
  }
  return Array.from({ length: count }, (_, index) => toVersion(new Date(start + index * 1000)));
}
