export type CheckConflict = { kind: "foal_date" | "sire" | "dam" | "owner"; question: string; left: string; right: string };

export function secondCheck(left: Record<string, string>, right: Record<string, string>): CheckConflict[] {
  const kinds = ["foal_date", "sire", "dam", "owner"] as const;
  const out: CheckConflict[] = [];
  for (const kind of kinds) {
    const a = (left[kind] ?? "").trim();
    const b = (right[kind] ?? "").trim();
    if (a && b && a.toLowerCase() !== b.toLowerCase()) {
      out.push({
        kind,
        left: a,
        right: b,
        question: `Two papers disagree on ${kind.replace("_", " ")}: "${a}" and "${b}". Which one is right?`,
      });
    }
  }
  return out;
}
