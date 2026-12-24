import { describe, expect, it } from "vitest";
import { bordersWithoutColor, classLists } from "./class-lists";

describe("classLists", () => {
  it("reads the texts of className, cn, cva and class constants", () => {
    const source = `
      const PEEK_CLASS = "z-30";
      const styles = cva("flex", { variants: { size: { sm: "h-7 text-xs" } }, defaultVariants: { size: "sm" } });
      const a = <p id="none" className="p-2" menuClassName={wide ? "w-4" : ""} />;
      const b = <p className={cn("m-1", side === "left" && "left-0", \`gap-1 \${x ? "pl-7" : ""} pr-2\`)} />;`;
    expect(classLists(source)).toEqual([
      ["z-30"], ["flex"], ["h-7", "text-xs"], ["p-2"], ["w-4"], ["m-1"], ["left-0"], ["gap-1"], ["pl-7"], ["pr-2"],
    ]);
  });
});

describe("bordersWithoutColor", () => {
  it.each(["border", "border-r", "border-2", "border-b-[3px]", "md:border-l", "group-data-[side=left]:border-r"])("finds %s", (name) => {
    expect(bordersWithoutColor(["flex", "border-dashed", name])).toEqual([name]);
  });

  it("accepts a color for all variants or for the same ones", () => {
    expect(bordersWithoutColor(["border-border", "md:border-l"])).toEqual([]);
    expect(bordersWithoutColor(["md:border-l", "md:border-sidebar-border"])).toEqual([]);
    expect(bordersWithoutColor(["border-r", "hover:border-border"])).toEqual(["border-r"]);
  });

  it("accepts a border that is not drawn", () => {
    expect(bordersWithoutColor(["border-0", "file:border-0"])).toEqual([]);
  });
});
