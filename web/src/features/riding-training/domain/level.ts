// Points and level. The points a ride adds come from Admin (0: no points); the levels from the list "level".
export type LevelEntry = { label: string; detail: { at?: number } };
export type Level = { points: number; label: string; next: { label: string; toGo: number } | null };

export function levelFor(rides: number, pointsEach: number, levels: readonly LevelEntry[]): Level | null {
  if (!(pointsEach > 0)) return null;
  const points = rides * pointsEach;
  const steps = levels.map((l) => ({ label: l.label, at: Number(l.detail.at) })).filter((l) => Number.isFinite(l.at)).sort((a, b) => a.at - b.at);
  const here = steps.filter((l) => l.at <= points).at(-1);
  if (!here) return null;
  const up = steps.find((l) => l.at > points);
  return { points, label: here.label, next: up ? { label: up.label, toGo: up.at - points } : null };
}
