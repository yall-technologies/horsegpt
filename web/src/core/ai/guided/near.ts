// A word typed one slip away from a word a list knows: a letter missed, doubled, wrong or swapped.
// Only words of five letters or more, and only when there is one way to read it. Never use it on a name, number or date.
const SHORTEST = 5, SAME_START = 4;

/** Is `b` one slip from `a`? */
function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) {
    const [long, short] = a.length > b.length ? [a, b] : [b, a];
    return long.slice(i + 1) === short.slice(i);
  }
  const swapped = a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  return swapped || a.slice(i + 1) === b.slice(i + 1);
}

/** The known word this one stands for, or null. A first letter is rarely the slip, so it must match. */
export function near(word: string, known: Iterable<string>): string | null {
  const said = word.toLowerCase();
  if (said.length < SHORTEST || !/^\p{L}+$/u.test(said)) return null;
  const fits: string[] = [];
  for (const k of known) {
    if (k === said) return null;
    if (k[0] === said[0] && oneSlip(said, k)) fits.push(k);
  }
  if (!fits.length) return null;
  const best = fits.sort((a, b) => b.length - a.length)[0]!;
  // "wormd" is worm or wormed: the same word. Two different words = no reading.
  return fits.every((f) => f.slice(0, SAME_START) === best.slice(0, SAME_START)) ? best : null;
}
