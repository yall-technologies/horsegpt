// W50 (RS-49): the My Results timeline. One list, newest first, of the member's own runs and the placings of the
// horses and riders they follow, with filters by discipline, level, association (source) and status. Pure: the
// server reads rows, this merges, filters and offers the filter choices. Runs the same on phone and server.

export type TimelineLine = {
  key: string;
  at: string; // ISO date or timestamp the line happened (run date, else when it was posted)
  why: "mine" | "following";
  whyLabel: string | null; // the follow that brought it in
  horse: string | null;
  rider: string | null;
  event: string | null;
  className: string | null;
  place: number | null;
  timeText: string | null;
  moneyCents: number;
  discipline: string | null;
  level: string | null; // division or level as posted
  association: string | null; // source as posted
  status: string; // unofficial, official, corrected, unverified, verified...
};

export type TimelineFilter = { discipline?: string | null; level?: string | null; association?: string | null; status?: string | null };
export const FILTER_KEYS = ["discipline", "level", "association", "status"] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

const same = (a: string | null, b: string | null | undefined) => !b || (a ?? "").toLowerCase() === b.toLowerCase();

// Same run seen twice (mine and a follow) shows once, as mine.
export function mergeTimeline(lists: TimelineLine[][], limit: number): TimelineLine[] {
  const seen = new Map<string, TimelineLine>();
  for (const list of lists) {
    for (const l of list) {
      const prior = seen.get(l.key);
      if (!prior || (prior.why === "following" && l.why === "mine")) seen.set(l.key, l);
    }
  }
  return [...seen.values()].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, Math.max(0, limit));
}

export function filterTimeline(lines: TimelineLine[], f: TimelineFilter): TimelineLine[] {
  return lines.filter((l) => same(l.discipline, f.discipline) && same(l.level, f.level) && same(l.association, f.association) && same(l.status, f.status));
}

// The values each filter can take, from the lines themselves, so no list of disciplines is kept in code.
export function filterChoices(lines: TimelineLine[]): Record<FilterKey, string[]> {
  const pick = (get: (l: TimelineLine) => string | null) =>
    [...new Set(lines.map(get).filter((v): v is string => !!v && v.trim() !== ""))].sort((a, b) => a.localeCompare(b));
  return { discipline: pick((l) => l.discipline), level: pick((l) => l.level), association: pick((l) => l.association), status: pick((l) => l.status) };
}

// Reads the filter from the page's search params, keeping only known keys and short values.
export function readFilter(sp: Record<string, string | string[] | undefined>, maxChars: number): TimelineFilter {
  const out: TimelineFilter = {};
  for (const k of FILTER_KEYS) {
    const v = sp[k];
    const s = (Array.isArray(v) ? v[0] : v)?.trim().slice(0, maxChars);
    if (s) out[k] = s;
  }
  return out;
}
