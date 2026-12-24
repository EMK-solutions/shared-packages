// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  useMenuFocusHandoff,
} from "./dropdown-menu";

afterEach(cleanup);

function HandoffItem(): React.JSX.Element {
  const handOff = useMenuFocusHandoff();
  return <DropdownMenuItem onSelect={handOff}>Rename</DropdownMenuItem>;
}

function renderMenu(onCheckedChange: (checked: boolean) => void = () => undefined): void {
  render(
    <DropdownMenu>
      <DropdownMenuTrigger>Options</DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        <DropdownMenuItem>Copy</DropdownMenuItem>
        <HandoffItem />
        <DropdownMenuCheckboxItem checked onCheckedChange={onCheckedChange}>
          Wrap lines
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>,
  );
}

describe("DropdownMenu", () => {
  it("opens from its trigger, shows what is checked, and passes on a change", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    renderMenu(onCheckedChange);
    expect(screen.queryByRole("menu")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Options" }));
    expect(screen.getByRole("menu").className).toContain("w-72");
    const item = screen.getByRole("menuitemcheckbox", { name: "Wrap lines" });
    expect(item.getAttribute("aria-checked")).toBe("true");
    await user.click(item);
    expect(onCheckedChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("returns focus to its trigger, unless an item hands it off", async () => {
    const user = userEvent.setup();
    renderMenu();
    const trigger = screen.getByRole("button", { name: "Options" });

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Copy" }));
    expect(document.activeElement).toBe(trigger);

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    expect(document.activeElement).not.toBe(trigger);
  });
});
