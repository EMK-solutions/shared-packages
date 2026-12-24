// The rule that released SQL never changes. Reads no files and runs no commands.

/**
 * One line for each file that differs from a release or is gone. A new file is fine.
 * @param {{ tag: string, files: Record<string, string> }[]} releases The SQL of each release: path and text.
 * @param {Record<string, string>} present The SQL of the checkout: path and text.
 * @returns {string[]}
 */
export function changedReleasedSql(releases, present) {
  /** @type {Map<string, string>} */
  const lines = new Map();
  for (const { tag, files } of releases) {
    for (const [file, text] of Object.entries(files)) {
      if (lines.has(file) || present[file] === text) continue;
      const problem = present[file] === undefined ? `is gone, and ${tag} has it` : `differs from ${tag}`;
      lines.set(file, `${file} ${problem}. Released SQL never changes.`);
    }
  }
  return [...lines.values()];
}
