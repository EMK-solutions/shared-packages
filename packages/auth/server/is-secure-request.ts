/** The first value of x-forwarded-proto, else the given protocol ("https:" or "http:"). */
export function isSecureRequest(headers: { get(name: string): string | null }, protocol?: string): boolean {
  const forwarded = headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
  return forwarded ? forwarded === "https" : protocol === "https:";
}
