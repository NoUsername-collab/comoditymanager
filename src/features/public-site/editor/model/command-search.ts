/**
 * The Ctrl+K search over the editor's places and commands. Typing matches
 * whatever the operator remembers of a name or its line, with or without
 * diacritics ("galerie", "poze", "culo"), and the names that start with what
 * was typed come first.
 */
export type SearchableCommand = {
  id: string;
  label: string;
  /** The line under the name; matched too, ranked below the name. */
  hint?: string;
  /** Other words it answers to (an old name, a plain word). */
  keywords?: readonly string[];
};

/** Lower case without diacritics: "Schimbă" → "schimba", "ș" → "s". */
export function foldText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en");
}

function words(text: string): string[] {
  return foldText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * How well a command answers what was typed: higher is better, 0 is no match.
 * Every typed word must start a word of the name, its line or its keywords.
 */
export function commandScore(command: SearchableCommand, query: string): number {
  const typed = words(query);
  if (typed.length === 0) return 1;
  const label = words(command.label);
  const rest = [...words(command.hint ?? ""), ...(command.keywords ?? []).flatMap(words)];
  let score = 0;
  for (const word of typed) {
    if (label.some((w) => w.startsWith(word))) score += 3;
    else if (rest.some((w) => w.startsWith(word))) score += 1;
    else return 0;
  }
  // A name that starts with the first typed word is what was meant.
  if (label[0]?.startsWith(typed[0])) score += 2;
  return score;
}

/** The commands that answer the query, best first; equal ones keep their order. */
export function searchCommands<T extends SearchableCommand>(
  commands: readonly T[],
  query: string,
): T[] {
  return commands
    .map((command, index) => ({ command, index, score: commandScore(command, query) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.command);
}
