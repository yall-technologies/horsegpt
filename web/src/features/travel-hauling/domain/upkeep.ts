// Which upkeep line counts for each part of a rig, and whether it is late. The newest line of a kind wins.
export type UpkeepLine = { kind: string; label: string | null; due_on: string | null; created_at: string };
export type Due = "late" | "soon" | "ok" | "none";
const DAY_MS = 86_400_000;

export const dueState = (dueOn: string | null, today: string, soonDays: number): Due => {
  if (!dueOn) return "none";
  const days = (Date.parse(`${dueOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS;
  return days < 0 ? "late" : days <= soonDays ? "soon" : "ok";
};

export function current<T extends UpkeepLine>(lines: T[]): T[] {
  const seen = new Map<string, T>();
  for (const l of [...lines].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const key = l.kind === "other" ? `other:${(l.label ?? "").toLowerCase()}` : l.kind;
    if (!seen.has(key)) seen.set(key, l);
  }
  return [...seen.values()].sort((a, b) => (a.due_on ?? "9").localeCompare(b.due_on ?? "9"));
}
