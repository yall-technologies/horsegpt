export type SourceRow = { id: string; name: string; killed: boolean; killed_at: string | null; match_hosts: string[] };

/** Switched-off sources first, then by name. Words match the name or the web address. */
export function pickSources(rows: SourceRow[], words: string): SourceRow[] {
  const q = words.trim().toLowerCase();
  return rows.filter((r) => !q || [r.name, ...r.match_hosts].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => Number(b.killed) - Number(a.killed) || a.name.localeCompare(b.name));
}
