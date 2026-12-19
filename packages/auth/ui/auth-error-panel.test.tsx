// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AUTH_ERROR_KEYS } from "../core/auth-error";
import { authMessages } from "../messages";
import { AuthErrorPanel } from "./auth-error-panel";
import { renderAuth, TEST_CONFIG } from "./testing/render-auth";
import type { AuthErrorKey } from "../core/auth-error";
import type { EmailLinkType } from "../core/email-link";

afterEach(cleanup);

function shownLinks(): (string | null)[][] {
  return screen.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]);
}

describe.each(["en", "fr"] as const)("AuthErrorPanel in %s", (locale) => {
  const { errors, errorPage } = authMessages[locale];
  const logIn = [errorPage.logIn, TEST_CONFIG.paths.login];

  it.each(AUTH_ERROR_KEYS)("explains %s and links on", (reason) => {
    renderAuth(<AuthErrorPanel reason={reason} config={TEST_CONFIG} />, locale);
    const text = reason === "linkOtherBrowser" ? errorPage.signInNotFinished : errors[reason];
    expect(screen.getByText(text)).toBeTruthy();
    expect(shownLinks()).toEqual([logIn]);
  });

  it.each<[EmailLinkType | null, boolean]>([
    ["recovery", false],
    ["invite", false],
    ["signup", true],
    ["email", true],
    [null, true],
  ])("after an expired link of type %s, explains where to get a new one: %s", (linkType, explains) => {
    renderAuth(<AuthErrorPanel reason="linkExpired" linkType={linkType} config={TEST_CONFIG} />, locale);
    expect(shownLinks()).toEqual([logIn]);
    expect(screen.queryByText(errorPage.linkHelp) !== null).toBe(explains);
  });

  it.each<[AuthErrorKey, EmailLinkType | null]>([
    ["passwordLinkRetired", "recovery"],
    ["linkOtherBrowser", "invite"],
    ["sessionMissing", null],
    ["linkExpired", "recovery"],
  ])("never links to a password page after %s", (reason, linkType) => {
    renderAuth(<AuthErrorPanel reason={reason} linkType={linkType} config={TEST_CONFIG} />, locale);
    expect(shownLinks()).toEqual([logIn]);
    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href") ?? "");
    expect(hrefs.filter((href) => href.includes("password"))).toEqual([]);
  });

  it.each(["network", "rateLimited"] as const)("offers the allowed return address again after %s", (reason) => {
    const next = "https://app.example/en/jobs?a=1";
    renderAuth(<AuthErrorPanel reason={reason} next={next} config={TEST_CONFIG} />, locale);
    const logInAgain = [errorPage.logIn, `${TEST_CONFIG.paths.login}?next=${encodeURIComponent(next)}`];
    expect(shownLinks()).toEqual([[errorPage.retry, next], logInAgain]);
  });

  it.each(["identityInUse", "linkingOff"] as const)("goes back to the allowed return address after %s", (reason) => {
    const next = "/en/settings/account";
    renderAuth(<AuthErrorPanel reason={reason} next={next} config={TEST_CONFIG} />, locale);
    const logInAfter = [errorPage.logIn, `${TEST_CONFIG.paths.login}?next=${encodeURIComponent(next)}`];
    expect(shownLinks()).toEqual([[errorPage.back, next], logInAfter]);
  });

  it.each([null, "https://evil.example/"])("does not go back to %s", (next) => {
    renderAuth(<AuthErrorPanel reason="identityInUse" next={next} config={TEST_CONFIG} />, locale);
    expect(shownLinks()).toEqual([logIn]);
  });

  it.each(["https://evil.example/", "/en/auth/update-password"])("never offers the address %s again", (next) => {
    renderAuth(<AuthErrorPanel reason="network" next={next} config={TEST_CONFIG} />, locale);
    expect(shownLinks()).toEqual([logIn]);
  });

  it.each([
    ["https://app.example/en/jobs?a=1", `?next=${encodeURIComponent("https://app.example/en/jobs?a=1")}`],
    ["https://evil.example/", ""],
  ])("takes the return address %s to log-in only when it is allowed", (next, query) => {
    renderAuth(<AuthErrorPanel reason="signInCancelled" next={next} config={TEST_CONFIG} />, locale);
    expect(shownLinks()).toEqual([[errorPage.logIn, `${TEST_CONFIG.paths.login}${query}`]]);
  });

  it.each(AUTH_ERROR_KEYS)("only links to log-in for %s when email sign-in is off", (reason) => {
    const config = { ...TEST_CONFIG, emailSignIn: false };
    renderAuth(<AuthErrorPanel reason={reason} linkType="recovery" config={config} />, locale);
    expect(shownLinks()).toEqual([logIn]);
    expect(screen.queryByText(errorPage.linkHelp)).toBeNull();
  });
});
