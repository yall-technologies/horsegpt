export type NameAlias = {
  scopeId: string;
  horseUuid: string;
  alias: string;
  aliasKind: "barn" | "race_day" | "rider_spelling" | "registered" | "non_registered";
  score: number;
};

export function rememberName(rows: readonly NameAlias[], next: NameAlias): NameAlias[] {
  const key = `${next.scopeId}|${next.alias.toLowerCase()}|${next.aliasKind}`;
  const rest = rows.filter((row) => `${row.scopeId}|${row.alias.toLowerCase()}|${row.aliasKind}` !== key);
  return [...rest, next];
}

export function lookupBarnName(rows: readonly NameAlias[], scopeId: string, alias: string): NameAlias | null {
  const hit = rows.find((row) => row.scopeId === scopeId && row.alias.toLowerCase() === alias.toLowerCase());
  return hit ?? null;
}

export function oneMatchScore(scores: readonly number[]): number {
  if (scores.length === 0) return 0;
  return Math.max(...scores);
}

export function undoName(rows: readonly NameAlias[], alias: string, scopeId: string): NameAlias[] {
  return rows.filter((row) => !(row.scopeId === scopeId && row.alias.toLowerCase() === alias.toLowerCase()));
}
