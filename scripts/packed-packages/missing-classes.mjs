// Finds the classes of a page that have no rule in its CSS.
import postcss from "postcss";

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const CLASS_IN_SELECTOR = /\.((?:\\[0-9a-f]{1,6}\s?|\\.|[\w-]|[\u0080-\uffff])+)/gi;
/** lucide-react marks its icons with these. They are not Tailwind classes. */
const ICON_MARKER = /^lucide(-|$)/;
/** `group` and `peer` mark an element for the variants of others, such as `group-hover:`. They have no rule. */
const STATE_MARKER = /^(group|peer)(\/|$)/;

function decodeEntities(text) {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (entity, hex, decimal, name) => {
    if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    return String.fromCodePoint(hex ? parseInt(hex, 16) : Number(decimal));
  });
}

function unescapeClass(escaped) {
  return escaped.replace(/\\(?:([0-9a-f]{1,6})\s?|(.))/gi, (_match, hex, char) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : char,
  );
}

function classesInHtml(html) {
  const attributes = [...html.matchAll(/\sclass="([^"]*)"/g)].map((match) => decodeEntities(match[1]));
  return new Set(attributes.flatMap((value) => value.split(/\s+/)).filter(Boolean));
}

function classesInCss(css) {
  const classes = new Set();
  postcss.parse(css).walkRules((rule) => {
    for (const match of rule.selector.matchAll(CLASS_IN_SELECTOR)) classes.add(unescapeClass(match[1]));
  });
  return classes;
}

/** The names that no selector of the CSS names. */
export function classesWithoutRule(names, css) {
  const styled = classesInCss(css);
  return [...new Set(names)].filter((name) => !ICON_MARKER.test(name) && !STATE_MARKER.test(name) && !styled.has(name));
}

/** The classes in the `class` attributes of the HTML that no selector of the CSS names. */
export function missingClasses(html, css) {
  return classesWithoutRule(classesInHtml(html), css);
}
