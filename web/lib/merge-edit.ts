export type Fields = Record<string, string | number | null>;

/**
 * Two people had the same form open. Keeps only what this person changed, so the other's changes stay.
 * A clash is a field both changed to different things: it is never overwritten without asking.
 */
export function mergeEdit(was: Fields, mine: Fields, now: Fields): { patch: Fields; clashes: string[] } {
  const same = (a: unknown, b: unknown) => String(a ?? "") === String(b ?? "");
  const patch: Fields = {}, clashes: string[] = [];
  for (const key of Object.keys(mine)) {
    if (same(mine[key], was[key]) || same(mine[key], now[key])) continue;
    if (same(was[key], now[key])) patch[key] = mine[key] ?? null;
    else clashes.push(key);
  }
  return { patch, clashes };
}
