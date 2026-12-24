import { describe, expect, it } from "vitest";
import { changelogSection, installCommand, parseTag, releaseAddress, releaseErrors } from "./release-rules.mjs";

const CHANGELOG = `# Changelog

## 0.2.0

Second release

- One change

## 0.1.01

Not a version

## 0.1.0

First release
`;

const UI_KIT_RELEASE = {
  tag: "ui-kit-v0.1.0",
  versions: { "ui-kit": "0.1.0", auth: "0.2.0", "app-nav": "0.2.0", accounts: "0.1.0", billing: "0.1.0" },
  changelog: CHANGELOG,
  tags: ["ui-kit-v0.1.0"],
  onMain: true,
};
const AUTH_RELEASE = { ...UI_KIT_RELEASE, tag: "auth-v0.2.0", tags: ["ui-kit-v0.1.0", "auth-v0.2.0"] };
const APP_NAV_RELEASE = { ...UI_KIT_RELEASE, tag: "app-nav-v0.2.0", tags: ["ui-kit-v0.1.0", "app-nav-v0.2.0"] };
const ACCOUNTS_RELEASE = { ...UI_KIT_RELEASE, tag: "accounts-v0.1.0", tags: ["accounts-v0.1.0"] };
const BILLING_RELEASE = { ...UI_KIT_RELEASE, tag: "billing-v0.1.0", tags: ["billing-v0.1.0"] };

describe("parseTag", () => {
  it("reads the package and the version", () => {
    expect(parseTag("ui-kit-v0.1.0")).toEqual({ name: "ui-kit", version: "0.1.0" });
    expect(parseTag("auth-v1.20.3")).toEqual({ name: "auth", version: "1.20.3" });
    expect(parseTag("app-nav-v0.1.0")).toEqual({ name: "app-nav", version: "0.1.0" });
    expect(parseTag("accounts-v0.1.0")).toEqual({ name: "accounts", version: "0.1.0" });
    expect(parseTag("billing-v0.1.0")).toEqual({ name: "billing", version: "0.1.0" });
  });

  it.each([
    "v0.1.0",
    "auth-0.1.0",
    "auth-v0.1",
    "auth-v0.1.0-x",
    "workflow-ui-v0.1.0",
    "auth-v0.1.00",
    "auth-v0.1.0\n",
    "accounts-v0.1",
    "account-v0.1.0",
    "billing-v0.1",
    "biling-v0.1.0",
    "",
  ])("refuses %j", (tag) => {
    expect(parseTag(tag)).toBeNull();
  });
});

describe("releaseAddress", () => {
  it("names the tag and the file", () => {
    expect(releaseAddress({ name: "ui-kit", version: "0.1.0" })).toBe(
      "https://github.com/EMK-solutions/shared-packages/releases/download/ui-kit-v0.1.0/emk-ui-kit-0.1.0.tgz",
    );
  });
});

describe("installCommand", () => {
  const DOWNLOADS = "https://github.com/EMK-solutions/shared-packages/releases/download";

  it("names the release", () => {
    expect(installCommand({ name: "ui-kit", version: "0.1.0" }, "0.1.0")).toBe(`pnpm add ${DOWNLOADS}/ui-kit-v0.1.0/emk-ui-kit-0.1.0.tgz`);
    expect(installCommand({ name: "auth", version: "0.2.0" }, "0.1.0")).toBe(`pnpm add ${DOWNLOADS}/auth-v0.2.0/emk-auth-0.2.0.tgz`);
    expect(installCommand({ name: "accounts", version: "0.1.0" }, "0.1.1")).toBe(`pnpm add ${DOWNLOADS}/accounts-v0.1.0/emk-accounts-0.1.0.tgz`);
    expect(installCommand({ name: "billing", version: "0.1.0" }, "0.1.1")).toBe(`pnpm add ${DOWNLOADS}/billing-v0.1.0/emk-billing-0.1.0.tgz`);
  });

  it("names ui-kit too for app-nav", () => {
    expect(installCommand({ name: "app-nav", version: "0.1.0" }, "0.1.1")).toBe(
      `pnpm add \\\n  ${DOWNLOADS}/ui-kit-v0.1.1/emk-ui-kit-0.1.1.tgz \\\n  ${DOWNLOADS}/app-nav-v0.1.0/emk-app-nav-0.1.0.tgz`,
    );
  });
});

describe("changelogSection", () => {
  it("finds the first, a middle and the last section", () => {
    expect(changelogSection(CHANGELOG, "0.2.0")).toBe("Second release\n\n- One change");
    expect(changelogSection(CHANGELOG, "0.1.01")).toBe("Not a version");
    expect(changelogSection(CHANGELOG, "0.1.0")).toBe("First release");
  });

  it("does not take a longer version for a shorter one", () => {
    expect(changelogSection("## 0.1.01\n\nText", "0.1.0")).toBeNull();
    expect(changelogSection("## 0.1.0\n\nText", "0.1.01")).toBeNull();
  });

  it("reads Windows line ends", () => {
    expect(changelogSection(CHANGELOG.replaceAll("\n", "\r\n"), "0.2.0")).toBe("Second release\n\n- One change");
  });

  it("gives an empty text for a section without one", () => {
    expect(changelogSection("## 0.2.0\n\n## 0.1.0\n\nText", "0.2.0")).toBe("");
  });
});

describe("releaseErrors", () => {
  it("accepts a correct release of each package", () => {
    expect(releaseErrors(UI_KIT_RELEASE)).toEqual([]);
    expect(releaseErrors(AUTH_RELEASE)).toEqual([]);
    expect(releaseErrors(APP_NAV_RELEASE)).toEqual([]);
  });

  it("accepts accounts and billing without a tag of ui-kit", () => {
    expect(releaseErrors(ACCOUNTS_RELEASE)).toEqual([]);
    expect(releaseErrors(BILLING_RELEASE)).toEqual([]);
  });

  it("reports only the tag when it is unknown", () => {
    expect(releaseErrors({ ...AUTH_RELEASE, tag: "v0.2.0", onMain: false })).toEqual([
      "v0.2.0 is no release tag. Use ui-kit-v<x.y.z>, auth-v<x.y.z>, app-nav-v<x.y.z>, accounts-v<x.y.z> or billing-v<x.y.z>.",
    ]);
  });

  it("reports a version that differs from package.json", () => {
    expect(releaseErrors({ ...AUTH_RELEASE, versions: { ...AUTH_RELEASE.versions, auth: "0.1.0" } })).toEqual([
      "auth-v0.2.0 does not match version 0.1.0 in packages/auth/package.json.",
    ]);
  });

  it("reports a changelog without the section", () => {
    expect(releaseErrors({ ...AUTH_RELEASE, changelog: "# Changelog\n" })).toEqual([
      'packages/auth/CHANGELOG.md has no section "## 0.2.0".',
    ]);
  });

  it("reports an empty section", () => {
    expect(releaseErrors({ ...AUTH_RELEASE, changelog: "## 0.2.0\n\n## 0.1.0\n\nText" })).toEqual([
      'The section "## 0.2.0" of packages/auth/CHANGELOG.md is empty.',
    ]);
  });

  it("reports a commit that is not on main", () => {
    expect(releaseErrors({ ...UI_KIT_RELEASE, onMain: false })).toEqual(["The commit is not on main."]);
  });

  it("reports a package that needs ui-kit without the tag of the present ui-kit", () => {
    expect(releaseErrors({ ...AUTH_RELEASE, tags: ["auth-v0.2.0", "ui-kit-v0.0.9"] })).toEqual([
      "auth needs the release of ui-kit first: the tag ui-kit-v0.1.0 does not exist.",
    ]);
    expect(releaseErrors({ ...APP_NAV_RELEASE, tags: ["app-nav-v0.2.0"] })).toEqual([
      "app-nav needs the release of ui-kit first: the tag ui-kit-v0.1.0 does not exist.",
    ]);
  });
});
