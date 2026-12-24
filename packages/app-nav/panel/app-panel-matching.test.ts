import { describe, expect, it } from "vitest";
import { findActiveDestinationId, resolveProfileId } from "./app-panel-matching";

const PROFILE_RULES = [{ profileId: "shop", pathPrefix: "/shop" }] as const;

describe("resolveProfileId", () => {
  it.each([
    ["/", "core"],
    ["/products/site", "core"],
    ["/shop", "shop"],
    ["/shop/42", "shop"],
    ["/shop-archive", "core"],
  ])("resolves %s to %s", (pathname, expected) => {
    expect(resolveProfileId(pathname, PROFILE_RULES, "core")).toBe(expected);
  });
});

describe("findActiveDestinationId", () => {
  const destinations = [
    { destinationId: "shop", href: "/shop", match: "prefix" },
    { destinationId: "carts", href: "/shop/carts", match: "prefix" },
    { destinationId: "customers", href: "/shop/customers", match: "prefix" },
    { destinationId: "reports", href: "/shop/reports", match: "prefix" },
    { destinationId: "inbox", href: "/shop/inbox", match: "prefix" },
    { destinationId: "settings", href: "/shop/settings", match: "prefix" },
    { destinationId: "archive", href: "/shop-archive", match: "exact" },
  ] as const;

  it("supports exact and prefix matching at segment boundaries", () => {
    expect(findActiveDestinationId("/shop/42", destinations)).toBe("shop");
    expect(findActiveDestinationId("/shop-archive", destinations)).toBe("archive");
    expect(findActiveDestinationId("/shop-archive/old", destinations)).toBeUndefined();
  });

  it("gives the more specific destination precedence", () => {
    expect(findActiveDestinationId("/shop/settings/notifications", destinations)).toBe("settings");
  });

  it.each(["carts", "customers", "reports", "inbox", "settings"])(
    "treats reserved shop segment %s as its static destination",
    (segment) => {
      expect(findActiveDestinationId(`/shop/${segment}`, destinations)).toBe(segment);
    },
  );
});
