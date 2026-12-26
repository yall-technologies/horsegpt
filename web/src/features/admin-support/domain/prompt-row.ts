export type PromptVersion = { key: string; version: number; body: string; active: boolean; notes: string | null; created_at: string };
export type PromptRow = { key: string; about: string; body: string; version: number; changed: string; last: string | null; before: number | null };

/** One row for each instruction: what it is for, what the AI gets now, and the version to go back to. */
export function promptRows(versions: readonly PromptVersion[]): PromptRow[] {
  return [...new Set(versions.map((v) => v.key))].sort().flatMap((key) => {
    const all = versions.filter((v) => v.key === key).sort((a, b) => a.version - b.version);
    const now = all.find((v) => v.active);
    if (!now) return [];
    return [{ key, about: all[0]!.notes ?? "", body: now.body, version: now.version, changed: now.created_at,
      last: now === all[0] ? null : now.notes, before: all.filter((v) => v.version < now.version).at(-1)?.version ?? null }];
  });
}
