// My newest message with words that I can still edit (the up arrow on a laptop opens it). Rows come oldest first.
export function lastMineId(rows: { id: string; from_me: boolean; hidden: boolean; body: string | null }[]): string | null {
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const m = rows[i];
    if (m && m.from_me && !m.hidden && m.body) return m.id;
  }
  return null;
}
