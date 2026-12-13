import { describe, expect, it } from "vitest";
import { canDisconnect, connectableProviders } from "./sign-in-identities";
import type { AuthProvider } from "./auth-site-config";
import type { SignInMethod } from "./sign-in-identities";

function method(provider: string, identityId: string = provider): SignInMethod {
  return { identityId, provider, email: "a@example.com" };
}

const CONFIG = { providers: ["google", "github"] as readonly AuthProvider[], emailSignIn: true };
const NO_EMAIL = { ...CONFIG, emailSignIn: false };

describe("canDisconnect", () => {
  it.each([
    { name: "the only provider", methods: [method("google")], id: "google", config: CONFIG, allowed: false },
    { name: "one of two providers", methods: [method("google"), method("github")], id: "github", config: NO_EMAIL, allowed: true },
    { name: "a provider next to email", methods: [method("google"), method("email")], id: "google", config: CONFIG, allowed: true },
    { name: "a provider next to email that is off", methods: [method("google"), method("email")], id: "google", config: NO_EMAIL, allowed: false },
    { name: "email", methods: [method("google"), method("email")], id: "email", config: CONFIG, allowed: false },
    { name: "a provider next to one that is not configured", methods: [method("google"), method("gitlab")], id: "google", config: CONFIG, allowed: false },
    { name: "a provider that is not configured", methods: [method("google"), method("gitlab")], id: "gitlab", config: CONFIG, allowed: false },
    { name: "one of two Google identities", methods: [method("google", "g-1"), method("google", "g-2")], id: "g-1", config: NO_EMAIL, allowed: true },
    { name: "an unknown id", methods: [method("google"), method("github")], id: "other", config: CONFIG, allowed: false },
  ])("$name: $allowed", ({ methods, id, config, allowed }) => {
    expect(canDisconnect(methods, id, config)).toBe(allowed);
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
