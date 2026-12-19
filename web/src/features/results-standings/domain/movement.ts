// Board movement (W43): how far each name moved since the last snapshot, and which side of the qualification line
// it sits on. Pure: the snapshot and the line come from the database (standings_snapshots, standings_boards).
export type Moved = { name: string; ref: string | null; rank: number; was: number | null; change: number | null; inside: boolean | null };

export function movement(now: { rank: number; name: string; ref: string | null }[], before: { rank: number; name: string; ref: string | null }[], qualify: number | null): Moved[] {
  const key = (r: { name: string; ref: string | null }) => r.ref ?? r.name.toLowerCase();
  const was = new Map(before.map((r) => [key(r), r.rank]));
  return now.map((r) => {
    const w = was.get(key(r)) ?? null;
    return { name: r.name, ref: r.ref, rank: r.rank, was: w, change: w == null ? null : w - r.rank, inside: qualify == null ? null : r.rank <= qualify };
  });
}

export const moveWords = (m: Moved) => (m.change == null ? "new" : m.change > 0 ? `up ${m.change}` : m.change < 0 ? `down ${-m.change}` : "same");
