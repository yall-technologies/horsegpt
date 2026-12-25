// The best time on a horse's or rider's page. A breakaway or a pole run is timed on another course than a barrel run,
// so times are only compared inside one sport: barrels when there are any, else the sport with the most timed runs.
type TimedLine = { discipline: string | null; place: string | null; time_sec: number | null };
const BARRELS = "barrel racing";

/** A place, or no word at all. Words such as Out, No time, Exhibition or Time unclear mark a time that didn't count. */
const counts = (l: TimedLine) => l.time_sec != null && l.time_sec > 0 && (!l.place || /\d/.test(l.place));

/** The best time, and the sport it was run in when the lines hold more than one timed sport. Null when no time counts. */
export function bestTime(lines: TimedLine[]): { time: number; sport: string | null } | null {
  const sports = new Map<string, { name: string | null; times: number[] }>();
  for (const l of lines.filter(counts)) {
    const key = (l.discipline ?? "").trim().toLowerCase();
    const sport = sports.get(key) ?? { name: l.discipline, times: [] };
    sport.times.push(l.time_sec!);
    sports.set(key, sport);
  }
  const lead = sports.get(BARRELS) ?? [...sports.values()].sort((a, b) => b.times.length - a.times.length)[0];
  if (!lead) return null;
  return { time: lead.times.reduce((a, b) => Math.min(a, b)), sport: sports.size > 1 ? lead.name : null };
}
