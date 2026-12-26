// How new the newest result of each source is. Quiet doesn't mean wrong: some sources only post after a show ends.
export type SourceLatest = { src: string; latest: string | null; events: number };
export type Fresh = SourceLatest & { name: string; daysOld: number | null; quiet: boolean };
const DAY_MS = 86_400_000;
const NAMES: Record<string, string> = { barrel: "Barrel races, from the producers' own pages", wpra: "WPRA rodeos", prca: "PRCA rodeos", equine: "Shows, cow horse, reining, racing and English sport" };

export function freshness(all: SourceLatest[], quietAfter: number | null, now: number): Fresh[] {
  return all.map((s) => {
    const daysOld = s.latest ? Math.max(0, Math.floor((now - Date.parse(s.latest)) / DAY_MS)) : null;
    return { ...s, name: NAMES[s.src] ?? s.src, daysOld, quiet: quietAfter !== null && (daysOld === null || daysOld > quietAfter) };
  });
}
