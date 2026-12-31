import Stripe from "stripe";

/** The version that this code was written for. Without it, the account decides, and an answer could change its shape. */
export const STRIPE_API_VERSION = "2026-12-16.endive";

/** Whether a key moves real money, or null for a text that is no secret key. A restricted key counts too. */
export function isLiveKey(secretKey: string): boolean | null {
  const mode = /^(?:sk|rk)_(live|test)_/.exec(secretKey)?.[1];
  return mode === undefined ? null : mode === "live";
}

export interface StripeConnection {
  secretKey: string;
  /** Another server, for tests only. */
  server?: { host: string; port: number; protocol: "http" };
}

/** A person waits for most calls, so each try has 10 seconds. The library repeats a failed one twice. */
export function createStripe({ secretKey, server }: StripeConnection): Stripe {
  return new Stripe(secretKey, { apiVersion: STRIPE_API_VERSION, timeout: 10_000, maxNetworkRetries: 2, telemetry: false, ...server });
}
