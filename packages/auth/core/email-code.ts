/** The digits that Supabase sends. The dashboard decides the length; the form accepts every length it allows. */
export const EMAIL_CODE_DIGITS = { min: 6, max: 10 } as const;

/** How long a code works, in minutes. Must match "Email OTP Expiration" in the dashboard, and `otp_expiry` in the `supabase/config.toml` of the app. */
export const EMAIL_CODE_VALID_MINUTES = 10;

const SEPARATORS = /[\s-]/g;
const DIGITS_ONLY = /^\d+$/;

/** The code without spaces and hyphens, or null when it is not 6 to 10 digits. */
export function normalizeEmailCode(input: string): string | null {
  const code = input.replace(SEPARATORS, "");
  const fits = code.length >= EMAIL_CODE_DIGITS.min && code.length <= EMAIL_CODE_DIGITS.max;
  return fits && DIGITS_ONLY.test(code) ? code : null;
}
