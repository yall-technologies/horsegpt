// W22 (RS-26): Where to enter. Upcoming events ranked from the member's own past results: events where they have
// cashed before first, then events that run what they run, soonest first. Pure; stats only (BET-1), no prices.
export type PlanEvent = { id: string; slug: string | null; name: string; starts_on: string | null; city: string | null; disciplines: string[]; entries_close_at: string | null };
export type PastRun = { event_name: string | null; discipline: string | null; money_cents: number; place: number | null };
export type PlanRow = PlanEvent & { pastRuns: number; pastMoneyCents: number; bestPlace: number | null; fits: boolean; why: string };

const norm = (s: string | null) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

export function planEvents(events: PlanEvent[], runs: PastRun[]): PlanRow[] {
  const mine = new Set(runs.map((r) => norm(r.discipline)).filter(Boolean));
  return events.map((e) => {
    const here = runs.filter((r) => norm(r.event_name) === norm(e.name));
    const money = here.reduce((a, r) => a + r.money_cents, 0);
    const places = here.map((r) => r.place).filter((p): p is number => p != null);
    const fits = e.disciplines.some((d) => mine.has(norm(d)));
    const why = here.length ? `You ran here ${here.length} times before${money > 0 ? " and cashed" : ""}.` : fits ? "It runs what you run." : "New to you.";
    return { ...e, pastRuns: here.length, pastMoneyCents: money, bestPlace: places.length ? Math.min(...places) : null, fits, why };
  }).sort((a, b) => b.pastMoneyCents - a.pastMoneyCents || Number(b.fits) - Number(a.fits) || (a.starts_on ?? "").localeCompare(b.starts_on ?? ""));
}
