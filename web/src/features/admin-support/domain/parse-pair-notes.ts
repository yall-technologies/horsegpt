// The AI's answer about a list of name pairs: {"notes":[{"n":1,"says":"same|different|unsure","why":"..."}]}. Anything else is dropped.
export type PairNote = { n: number; says: "same" | "different" | "unsure"; why: string };
const SAYS = ["same", "different", "unsure"];
const WHY_MAX = 400;

export function parsePairNotes(raw: unknown, pairs: number): PairNote[] {
  const list = raw && typeof raw === "object" ? (raw as { notes?: unknown }).notes : null;
  if (!Array.isArray(list)) return [];
  const seen = new Set<number>();
  return list.flatMap((x) => {
    const { n, says, why } = (x ?? {}) as Record<string, unknown>;
    const at = Number(n);
    if (!Number.isInteger(at) || at < 1 || at > pairs || seen.has(at) || !SAYS.includes(String(says)) || typeof why !== "string" || !why.trim()) return [];
    seen.add(at);
    return [{ n: at, says: says as PairNote["says"], why: why.trim().slice(0, WHY_MAX) }];
  });
}
