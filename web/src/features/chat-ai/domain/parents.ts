type Ancestor = { path: string; ancestor_name: string | null };

const PEDIGREE_RE = /\b(?:sires?|sired|dams?|damsire|pedigrees?|bloodlines?|parents?|grand(?:sire|dam|parents?)|bred|padres?|madres?|pedigr[ií]|linaje|abuel[oa]s?)\b/i;

export const asksParents = (question: string) => PEDIGREE_RE.test(question);

// A parent named from memory was wrong on the live site, and so was a stallion written up as a mother.
export const PARENT_RULE = "\nParents: name a horse's sire, dam or any ancestor only when a lookup or saved fact in this answer states it, and cite that source. Never name one from memory, not even as unconfirmed: say it isn't in our records, or look it up. A sire is the father (\"by\"), a dam is the mother (\"out of\"). Write a pedigree as one line per horse, \"Name: sire X, dam Y\", never as a table with the sire's side and the dam's side in columns.";

/** Each horse in a pedigree with its own two parents, so nobody has to work out who "sire's dam's sire" belongs to. */
export function parentLines(name: string, rows: readonly Ancestor[]): string[] {
  const at = new Map(rows.map((r) => [r.path, r.ancestor_name]));
  return ["", ...at.keys()].flatMap((path) => {
    const horse = path ? at.get(path) : name;
    const sire = at.get(`${path}S`), dam = at.get(`${path}D`);
    if (!horse || (!sire && !dam)) return [];
    return [`${horse}: sire ${sire ?? "not in our records"}, dam ${dam ?? "not in our records"}`];
  });
}
