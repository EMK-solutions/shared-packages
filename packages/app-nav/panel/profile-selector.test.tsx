// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileSelector } from "./profile-selector";

afterEach(cleanup);

describe("ProfileSelector", () => {
  it("identifies the selected profile and invokes the named action", () => {
    const selectShop = vi.fn();
    render(
      <ProfileSelector
        activeProfileId="core"
        selector={{
          label: "Product",
          options: [
            { profileId: "core", label: "Example", selectAction: { id: "select-core", label: "Open Example", invoke: vi.fn() } },
            { profileId: "shop", label: "Shop", selectAction: { id: "select-shop", label: "Open Shop", invoke: selectShop } },
          ],
        }}
      />,
    );

    expect(screen.getByRole("group", { name: "Product" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Example" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Shop" }));
    expect(selectShop).toHaveBeenCalledOnce();
  });
});
