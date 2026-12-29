// What a race is and how it reads. Pure, safe on the phone.
export type RaceStatus = "open" | "closed" | "official";
export type Race = {
  id: string; track: string; race_date: string; race_no: number; distance: string | null; surface: string; race_type: string | null;
  status: RaceStatus; created_by: string | null; discipline: string; starts_at: string | null; tz: string; source: "typed" | "show";
  event_id: string | null; class_id: string | null; go_round: number; stream_url: string | null; replay_url: string | null; results_by: string | null;
};
export type Runner = {
  id: string; card_id: string; program_no: string; horse_name: string; jockey: string | null; trainer: string | null;
  morning_line: string | null; scratched: boolean; finish_pos: number | null;
};
export type Phase = "open" | "off" | "official";

export const SURFACES = { dirt: "Dirt", turf: "Turf", synthetic: "Synthetic", other: "Other surface" } as const;
export const isSurface = (s: string): s is keyof typeof SURFACES => s in SURFACES;
/** Disciplines a member can choose when typing a race; a show's race takes the show's own word. */
export const DISCIPLINES = [["racing", "Horse racing"], ["quarter_horse_racing", "Quarter Horse racing"], ["harness", "Harness racing"], ["barrel_racing", "Barrel racing"], ["steeplechase", "Steeplechase"], ["endurance", "Endurance"], ["other", "Another sport"]] as const;
const DISCIPLINE = new Map<string, string>(DISCIPLINES);
export const disciplineName = (d: string) => DISCIPLINE.get(d) ?? (d.charAt(0).toUpperCase() + d.slice(1)).replaceAll("_", " ");

/** A show's race keeps this many letters of its class's name. */
const CLASS_KEPT = 60;
const MINUTE_MS = 60_000, HOUR_MIN = 60, DAY_MIN = 1440;

/** When picks close: post time less Admin's minutes. Null when the race has no post time. */
export const closesAt = (r: Pick<Race, "starts_at">, lockMinutes: number) => (r.starts_at ? new Date(r.starts_at).getTime() - lockMinutes * MINUTE_MS : null);

export function phaseOf(r: Pick<Race, "status" | "starts_at" | "race_date">, lockMinutes: number, now: number): Phase {
  if (r.status === "official") return "official";
  const end = closesAt(r, lockMinutes) ?? Date.parse(`${r.race_date}T12:00:00Z`) + DAY_MIN * MINUTE_MS;
  return r.status === "closed" || now >= end ? "off" : "open";
}
type PastLine = { event_date: string | null; class_name: string | null };
/** Could this "past result" be the very race on the page? A show of several days dates its results by its first day, so a class of the same name counts too. */
export const mayBeThisRace = (race: Pick<Race, "race_date" | "source" | "race_type">, p: PastLine) =>
  p.event_date === null || p.event_date >= race.race_date || (race.source === "show" && p.class_name !== null && p.class_name.slice(0, CLASS_KEPT) === race.race_type);
/** Do results stay covered on this race? It goes by whether there is anything to cover, not by "official": a show's places are saved before its class is final. */
export const coversResults = (wants: boolean, race: Pick<Race, "status" | "race_date" | "source" | "race_type">, runners: Pick<Runner, "finish_pos">[], past: PastLine[]) =>
  wants && (race.status === "official" || runners.some((e) => e.finish_pos !== null) || (race.status === "closed" && past.some((p) => mayBeThisRace(race, p))));
export const PHASES = { open: { label: "Picks open", tone: "teal" }, off: { label: "Picks closed", tone: "neutral" }, official: { label: "Results in", tone: "ok" } } as const;

/** "closes in 2 h 5 min", "closes in 3 days". */
export function leftWords(end: number, now: number): string {
  const m = Math.ceil((end - now) / MINUTE_MS);
  if (m <= 0) return "closed";
  if (m < HOUR_MIN) return `${m} min`;
  if (m < DAY_MIN) return m % HOUR_MIN ? `${Math.floor(m / HOUR_MIN)} h ${m % HOUR_MIN} min` : `${m / HOUR_MIN} h`;
  const d = Math.round(m / DAY_MIN);
  return `${d} ${d === 1 ? "day" : "days"}`;
}

/** "Sample Downs, race 4" for a race; "Open 4D, Sample Fall Classic" for a class at a show. */
export function raceName(r: Pick<Race, "source" | "track" | "race_no" | "race_type" | "go_round">): string {
  if (r.source !== "show") return `${r.track}, race ${r.race_no}`;
  return `${r.race_type ?? "Class"}${r.go_round > 1 ? `, round ${r.go_round}` : ""}, ${r.track}`;
}
export const raceFacts = (r: Race) => (r.source === "show" ? [disciplineName(r.discipline)]
  : [r.discipline === "racing" ? null : disciplineName(r.discipline), r.distance, SURFACES[r.surface as keyof typeof SURFACES], r.race_type]).filter(Boolean).join(" · ");
/** A show's horses have no program number of their own, so only a typed race shows one. */
export const runnerLabel = (r: Pick<Race, "source">, e: Runner) => (r.source === "show" ? [e.horse_name, e.jockey].filter(Boolean).join(", ") : `${e.program_no} ${e.horse_name}`);

export const byProgram = (a: Runner, b: Runner) => parseInt(a.program_no) - parseInt(b.program_no) || a.program_no.localeCompare(b.program_no);
