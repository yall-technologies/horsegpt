export type TimingHook = {
  id: string;
  sourceKind: "laser" | "split" | "manual";
  officialScorer: boolean;
  timeMs: number;
};

export function officialWinner(hooks: readonly TimingHook[]): TimingHook | null {
  if (hooks.length === 0) return null;
  const official = hooks.filter((h) => h.officialScorer);
  if (official.length === 1) return official[0] ?? null;
  if (official.length > 1) return official[0] ?? null;
  const laser = hooks.find((h) => h.sourceKind === "laser");
  return laser ?? hooks[0] ?? null;
}

export function markConflicts(hooks: readonly TimingHook[]): { winnerId: string | null; conflictIds: string[] } {
  const winner = officialWinner(hooks);
  return {
    winnerId: winner?.id ?? null,
    conflictIds: hooks.filter((h) => h.id !== winner?.id).map((h) => h.id),
  };
}
