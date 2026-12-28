import "server-only";

// Did the full reader show everything the file holds? It passes over what it can't make sense of without a word: a
// page the page count leaves out, a line in a font the page doesn't list. So the quick reader keeps the letter codes of
// every piece of text it saw, just as the file has them, and they are checked off here against the codes that were
// drawn. Codes, not letters: they are the same in both readers whatever the font does with them.

/** One piece of text as the file has it. `box`: it sits in a form box's own drawing. */
export type Piece = { codes: string; box: boolean };

const squash = (s: string) => s.replace(/\s+/g, "");

/** True when every piece in the file was drawn, as often as the file has it. */
export function allShown(inFile: readonly Piece[], drawn: readonly string[], typed: readonly string[]): boolean {
  const left = new Map<string, number>();
  for (const d of drawn) left.set(d, (left.get(d) ?? 0) + 1);
  // A form box may be drawn afresh from its stored value: then its words count, not its codes.
  const typedText = squash(typed.join(""));
  return inFile.every(({ codes, box }) => {
    const n = left.get(codes) ?? 0;
    if (n > 0) { left.set(codes, n - 1); return true; }
    return !squash(codes) || (box && typedText.includes(squash(codes)));
  });
}
