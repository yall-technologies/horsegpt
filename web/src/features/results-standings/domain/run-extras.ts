// The extra facts some sources publish per run (SaddleBook, NBHA): registered, division, go-round, and the event's producer.
// The results database sends them beside the normal result lines; this matches them back to each line.

export type RunMore = {
  event_ref: string | null; class_name: string | null; place: string | null; horse_ref: string | null; rider_ref: string | null;
  time_sec: number | string | null; registered: boolean | null; division: string | null; go_round: string | null;
  producer: string | null; producer_website: string | null;
};
type RunId = { class_name: string | null; place: string | null; horse_ref: string | null; rider_ref: string | null; time_sec: number | string | null };

const t = (v: number | string | null) => (v == null || v === "" || Number.isNaN(Number(v)) ? "" : String(Number(v)));
export const runKey = (eventRef: string | null, r: RunId) =>
  [eventRef ?? "", r.class_name ?? "", r.place ?? "", r.horse_ref ?? "", r.rider_ref ?? "", t(r.time_sec)].join("|");

export function indexRuns<T extends RunId>(rows: T[], eventRef: (r: T) => string | null): Map<string, T> {
  return new Map(rows.map((r) => [runKey(eventRef(r), r), r]));
}

// "Registered · 1D · Go-round 2": what a member reads under the run. Empty when the source didn't say.
export function runFacts(m: { registered: boolean | null; division: string | null; go_round: string | null } | undefined, goShown: boolean): string {
  if (!m) return "";
  return [
    m.registered == null ? null : m.registered ? "Registered" : "Not registered",
    m.division ? `Division ${m.division}` : null,
    m.go_round && !goShown ? `Go-round ${m.go_round}` : null,
  ].filter(Boolean).join(" · ");
}

// A producer website is shown only as an https/http link to a real host.
export function safeSite(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u.trim());
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

// "30.00; 40.00; 60.00" -> [30, 40, 60]; text that isn't a number list stays as the source wrote it.
export function feeList(s: string | null | undefined): number[] | string | null {
  if (!s) return null;
  const parts = s.split(/;\s*/).map((x) => Number(x.replace(/[$,]/g, "")));
  return parts.length && parts.every((x) => Number.isFinite(x)) ? parts : s;
}
