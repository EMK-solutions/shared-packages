import { describe, expect, it } from "vitest";
import { canDisconnect, connectableProviders, hasEmailCode } from "./sign-in-identities";
import type { AuthProvider } from "./auth-site-config";
import type { SignInMethod } from "./sign-in-identities";

function method(provider: string, identityId: string = provider): SignInMethod {
  return { identityId, provider, email: "a@example.com" };
}

const CONFIG = { providers: ["google", "github"] as readonly AuthProvider[], emailSignIn: true };
const GOOGLE_ONLY = { providers: ["google"] as readonly AuthProvider[] };

describe("hasEmailCode", () => {
  it.each([
    { name: "email sign-in on and a confirmed address", config: { emailSignIn: true }, email: "a@example.com", confirmed: true, code: true },
    { name: "an unconfirmed address", config: { emailSignIn: true }, email: "a@example.com", confirmed: false, code: false },
    { name: "email sign-in off", config: { emailSignIn: false }, email: "a@example.com", confirmed: true, code: false },
    { name: "no address", config: { emailSignIn: true }, email: null, confirmed: true, code: false },
    { name: "an empty address", config: { emailSignIn: true }, email: "  ", confirmed: true, code: false },
  ])("$name: $code", ({ config, email, confirmed, code }) => {
    expect(hasEmailCode(config, email, confirmed)).toBe(code);
  });
});

describe("canDisconnect", () => {
  it.each([
    // The four accounts of the account page.
    { name: "an email-only account has no provider", methods: [method("email")], id: "email", emailCode: true, allowed: false },
    { name: "the only Google identity, even with a code", methods: [method("google")], id: "google", emailCode: true, allowed: false },
    { name: "Google next to GitHub", methods: [method("google"), method("github")], id: "google", emailCode: true, allowed: true },
    { name: "GitHub next to Google", methods: [method("google"), method("github")], id: "github", emailCode: true, allowed: true },
    { name: "Google next to an old email identity", methods: [method("google"), method("email")], id: "google", emailCode: true, allowed: true },
    // Without a code.
    { name: "Google next to GitHub, without a code", methods: [method("google"), method("github")], id: "google", emailCode: false, allowed: true },
    { name: "Google next to an old email identity, without a code", methods: [method("google"), method("email")], id: "google", emailCode: false, allowed: false },
    { name: "an old email identity", methods: [method("google"), method("email")], id: "email", emailCode: true, allowed: false },
    // Providers that this site does not offer.
    { name: "a provider next to one that is not configured, without a code", methods: [method("google"), method("gitlab")], id: "google", emailCode: false, allowed: false },
    { name: "a provider next to one that is not configured, with a code", methods: [method("google"), method("gitlab")], id: "google", emailCode: true, allowed: true },
    { name: "a provider that is not configured", methods: [method("google"), method("gitlab")], id: "gitlab", emailCode: true, allowed: false },
    { name: "one of two Google identities", methods: [method("google", "g-1"), method("google", "g-2")], id: "g-1", emailCode: false, allowed: true },
    { name: "an unknown id", methods: [method("google"), method("github")], id: "other", emailCode: true, allowed: false },
  ])("$name: $allowed", ({ methods, id, emailCode, allowed }) => {
    expect(canDisconnect(methods, id, CONFIG, emailCode)).toBe(allowed);
  });

  it("does not count a provider that this site no longer offers as another way", () => {
    expect(canDisconnect([method("google"), method("github")], "google", GOOGLE_ONLY, false)).toBe(false);
    expect(canDisconnect([method("google"), method("github")], "github", GOOGLE_ONLY, true)).toBe(false);
  });
});

describe("connectableProviders", () => {
  it("gives the providers without a method in the order of the config", () => {
    expect(connectableProviders([], CONFIG)).toEqual(["google", "github"]);
    expect(connectableProviders([], { providers: ["github", "google"] })).toEqual(["github", "google"]);
    expect(connectableProviders([method("email"), method("google")], CONFIG)).toEqual(["github"]);
    expect(connectableProviders([method("github"), method("google")], CONFIG)).toEqual([]);
  });
});
