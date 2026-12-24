import type { ProductCopy } from "./product-copies";
import type { ReleasedFile } from "./released-files";

export type CopyProblemKind = "missing" | "edited" | "repeated" | "unknown" | "out-of-order";

export interface CopyProblem {
  kind: CopyProblemKind;
  /** The released name of a missing file, else the file name of the copy. */
  file: string;
  /** The first line that differs. Only for `edited`. */
  line?: number;
}

/** The number of the first line that differs, or null. Windows line ends count as equal. */
function firstDifferentLine(released: string, copy: string): number | null {
  const expected = released.replaceAll("\r\n", "\n");
  const actual = copy.replaceAll("\r\n", "\n");
  if (expected === actual) return null;
  let position = 0;
  while (position < expected.length && expected[position] === actual[position]) position += 1;
  return expected.slice(0, position).split("\n").length;
}

function problemsOfCopy(
  copy: ProductCopy,
  released: ReleasedFile | undefined,
  others: readonly ProductCopy[],
): CopyProblem[] {
  const { file } = copy;
  const problems: CopyProblem[] = [];
  if (released) {
    const line = firstDifferentLine(released.content, copy.content);
    if (line !== null) problems.push({ kind: "edited", file, line });
    // The first copy is the right one, so only the later ones are reported.
    if (others.some((other) => other.name === copy.name && other.file < file)) problems.push({ kind: "repeated", file });
  } else {
    problems.push({ kind: "unknown", file });
  }
  // The versions are compared as text, as Supabase does.
  if (others.some((other) => other.name.slice(0, 4) < copy.name.slice(0, 4) && other.version >= copy.version)) {
    problems.push({ kind: "out-of-order", file });
  }
  return problems;
}

/** Compares the copies of a product with the released files. No problem means an empty list. */
export function findCopyProblems(released: readonly ReleasedFile[], copies: readonly ProductCopy[]): CopyProblem[] {
  const missing = released
    .filter(({ name }) => !copies.some((copy) => copy.name === name))
    .map(({ name }): CopyProblem => ({ kind: "missing", file: name }));
  const releasedByName = new Map(released.map((file) => [file.name, file]));
  return [...missing, ...copies.flatMap((copy) => problemsOfCopy(copy, releasedByName.get(copy.name), copies))];
}

/** The problem and what to do about it, for a person. `name` is the name of the package, for example "accounts". */
export function describeCopyProblem({ kind, file, line }: CopyProblem, name: string): string {
  switch (kind) {
    case "missing":
      return `${file} has no copy in this folder. Run "emk-${name} copy".`;
    case "edited":
      return `${file} differs from the released file in line ${line}. Restore the file. For a change, write a migration of your own.`;
    case "repeated":
      return `${file} is a second copy of the same released file. Delete the copy that is not applied yet.`;
    case "unknown":
      return `${file} is not in this version of @emk/${name}. Install the version that has it.`;
    case "out-of-order":
      return `${file} does not run after the copies with a lower number. Correct the time in the name of the copy that is not applied yet.`;
  }
}
