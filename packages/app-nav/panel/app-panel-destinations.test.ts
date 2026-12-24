import { describe, expect, it } from "vitest";
import { profileDestinations, sectionDestinations } from "./app-panel-destinations";

const section = {
  id: "workspace",
  label: "Workspace",
  destinations: [{
    id: "products",
    label: "Products",
    href: "/products",
    children: {
      available: [{ id: "website", label: "Website", href: "/projects/website" }],
      visible: [],
      browseAction: { id: "browse", label: "Browse all", invoke: (): void => undefined },
      loadingLabel: "Loading",
      emptyLabel: "No products",
      noMatchesLabel: "No matches",
      searchLabel: "Search products",
      clearSearchLabel: "Clear",
    },
  }],
};

describe("app-panel destinations", () => {
  it("flattens child destinations for active matching", () => {
    expect(sectionDestinations(section).map((row) => row.id)).toEqual(["products", "website"]);
    expect(profileDestinations({ id: "core", label: "Core", homeHref: "/", sections: [section] }))
      .toHaveLength(2);
  });
});
