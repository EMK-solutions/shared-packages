import ts from "typescript";

const CLASS_FUNCTIONS = new Set(["cn", "cva"]);
/** A border with a width and no color. `border-0` and a border style draw nothing by themselves. */
const BORDER_WIDTH = /^border(-[trblxyse])?(-(?!0$)\d+|-\[[\d.]+\w*\])?$/;
const BORDER_WITHOUT_COLOR = /^border(-[trblxyse])?(-\d+|-\[[\d.]+\w*\]|-(solid|dashed|dotted|double|hidden|none|collapse|separate))?$/;

function holdsClasses(node: ts.Node): boolean {
  if (ts.isJsxAttribute(node)) return /classname$/i.test(node.name.getText());
  if (ts.isCallExpression(node)) return CLASS_FUNCTIONS.has(node.expression.getText());
  return ts.isVariableDeclaration(node) && /_CLASS$/.test(node.name.getText());
}

/** Names a variant or a state, not a class. */
function holdsOtherTexts(node: ts.Node): boolean {
  if (ts.isPropertyAssignment(node)) return node.name.getText() === "defaultVariants";
  return ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken;
}

/** The class names of a component file, one list per text in the code. */
export function classLists(source: string): string[][] {
  const lists: string[][] = [];
  const visit = (node: ts.Node, inClasses: boolean): void => {
    if (inClasses && holdsOtherTexts(node)) return;
    if (inClasses && (ts.isStringLiteral(node) || ts.isTemplateLiteralToken(node))) {
      lists.push(node.text.split(/\s+/).filter(Boolean));
    }
    ts.forEachChild(node, (child) => visit(child, inClasses || holdsClasses(node)));
  };
  visit(ts.createSourceFile("component.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), false);
  return lists.filter((list) => list.length > 0);
}

/** The variants of a class and the class itself: `md:hover:border` is `md:hover:` and `border`. */
function splitVariants(className: string): { variants: string; name: string } {
  const [name] = className.match(/(?:\[[^\]]*\]|[^:[\]])+$/) ?? [className];
  return { variants: className.slice(0, className.length - name.length), name };
}

/** The border classes without a color for the same variants, or for all. Tailwind 4 draws those in the color of the text. */
export function bordersWithoutColor(classNames: string[]): string[] {
  const parts = classNames.map((className) => ({ className, ...splitVariants(className) }));
  const colored = new Set(
    parts.filter(({ name }) => name.startsWith("border-") && !BORDER_WITHOUT_COLOR.test(name)).map(({ variants }) => variants),
  );
  return parts
    .filter(({ name, variants }) => BORDER_WIDTH.test(name) && !colored.has("") && !colored.has(variants))
    .map(({ className }) => className);
}
