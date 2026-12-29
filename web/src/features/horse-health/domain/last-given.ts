export type Given = { horseId: string; drug: string; on: string };

/** The last day each medicine was given to each horse. */
export function lastGiven(rows: Given[]): Given[] {
  const last = new Map<string, Given>();
  for (const r of rows) { const key = `${r.horseId}:${r.drug.toLowerCase()}`, before = last.get(key); if (!before || r.on > before.on) last.set(key, r); }
  return [...last.values()];
}
