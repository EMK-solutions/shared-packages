import { describe, expect, it } from "vitest";
import { missingClasses } from "./missing-classes.mjs";

describe("missingClasses", () => {
  it("finds the rules of classes with special characters", () => {
    const html = '<a class="hover:underline gap-1.5 bg-primary/90 w-[2px] 2xl:p-4">x</a>';
    const css = String.raw`
      .hover\:underline { &:hover { text-decoration: underline } }
      .gap-1\.5, .bg-primary\/90 { gap: 1px }
      .w-\[2px\] { width: 2px }
      @media (min-width: 1px) { .\32 xl\:p-4 { padding: 1px } }`;
    expect(missingClasses(html, css)).toEqual([]);
  });

  it("decodes the entities of the HTML", () => {
    const html = '<b class="[&amp;_svg]:size-4 before:content-[&#x27;a&#39;] [&gt;p]:m-0">x</b>';
    const css = String.raw`.\[\&_svg\]\:size-4 svg{width:1px}.before\:content-\[\'a\'\]:before{color:red}.\[\>p\]\:m-0>p{margin:0}`;
    expect(missingClasses(html, css)).toEqual([]);
  });

  it("reports each class without a rule once", () => {
    const html = '<p class="flex p-4"><i class="p-4 m-1.5"></i></p>';
    expect(missingClasses(html, ".flex{display:flex}.p-40{padding:1px}.m-1{margin:1.5px}")).toEqual(["p-4", "m-1.5"]);
  });

  it("does not take a value or a comment of the CSS for a class", () => {
    expect(missingClasses('<p class="png">x</p>', ".flex{background:url(a.png)}/* .png */")).toEqual(["png"]);
  });

  it("skips the marker classes of lucide icons only", () => {
    expect(missingClasses('<svg class="lucide lucide-mail size-4"></svg>', "")).toEqual(["size-4"]);
  });

  it("skips the elements that only mark a group or a peer", () => {
    expect(missingClasses('<p class="group peer/menu-button group-x">x</p>', "")).toEqual(["group-x"]);
  });

  it("accepts a page without classes", () => {
    expect(missingClasses('<p class="">Text</p><p>class</p>', ".flex{display:flex}")).toEqual([]);
  });
});
