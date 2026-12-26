type Named = { id: string; name: string; barnName?: string | null };

/** What each horse goes by. Two that share a barn name also show their registered name, so nobody books the wrong one. */
export function callNames(horses: Named[]): Map<string, string> {
  const goesBy = (h: Named) => h.barnName?.trim() || h.name;
  const uses = new Map<string, number>();
  for (const h of horses) uses.set(goesBy(h).toLowerCase(), (uses.get(goesBy(h).toLowerCase()) ?? 0) + 1);
  return new Map(horses.map((h) => {
    const short = goesBy(h), shared = (uses.get(short.toLowerCase()) ?? 0) > 1;
    return [h.id, shared && short !== h.name ? `${short} (${h.name})` : short];
  }));
}
