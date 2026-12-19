// A page question's choices from the Ask form: one per line, blanks dropped, repeats kept once. Fewer than two means an
// open question (followers write their own answer).
export function questionChoices(raw: string): string[] | null {
  const lines = [...new Set(raw.split("\n").map((l) => l.trim()).filter(Boolean))];
  return lines.length >= 2 ? lines : null;
}
