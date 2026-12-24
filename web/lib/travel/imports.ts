// Checking CSV imports row by row before anything is saved. Pure functions (no server imports).
import { csvObjects, METERS_PER_MILE, readDate } from "./gpx.ts";

export type RowCheck<T> = { line: number; ok: boolean; value: T | null; errors: string[]; show: string[] };
export type ImportKind = "horses" | "health" | "rides";

export const MAX_ROWS = 500;

export const TEMPLATES: Record<ImportKind, { file: string; headers: string[]; sample: string[][] }> = {
  horses: {
    file: "horsegpt-horses.csv",
    headers: ["name", "registered_name", "breed", "sex", "color", "foal_year"],
    sample: [["Your horse's barn name", "Registered name", "Quarter Horse", "gelding", "sorrel", "2016"], ["Your next horse", "", "Paint", "mare", "bay", "2019"]],
  },
  health: {
    file: "horsegpt-health-records.csv",
    headers: ["date", "horse", "kind", "details"],
    sample: [["2026-03-04", "Your horse's barn name", "Coggins test", "Negative, Dr. Smith"], ["2026-04-10", "Your next horse", "Vaccine", "West Nile and EWT"]],
  },
  rides: {
    file: "horsegpt-rides.csv",
    headers: ["date", "minutes", "distance_miles", "horse", "notes"],
    sample: [["2026-05-01", "45", "3.2", "Your horse's barn name", "Trail loop"], ["2026-05-03", "30", "", "Your next horse", "Arena work"]],
  },
};

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export const templateCsv = (k: ImportKind) => [TEMPLATES[k].headers, ...TEMPLATES[k].sample].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";

const SEXES = ["mare", "stallion", "gelding", "filly", "colt", "unknown"];
const pick = (r: Record<string, string>, ...keys: string[]) => {
  for (const k of keys) if (r[k] !== undefined && r[k] !== "") return r[k];
  return "";
};

function rowsOf(text: string, need: string[][]): { rows: Record<string, string>[]; problem: string | null } {
  const { headers, rows } = csvObjects(text);
  if (!headers.length) return { rows: [], problem: "That file is empty." };
  const missing = need.filter((alts) => !alts.some((a) => headers.includes(a))).map((alts) => alts[0]);
  if (missing.length) return { rows: [], problem: `The first row needs these column names: ${missing.join(", ")}. Download the template to see the layout.` };
  if (!rows.length) return { rows: [], problem: "There are no rows under the column names." };
  if (rows.length > MAX_ROWS) return { rows: [], problem: `That's ${rows.length} rows. Import up to ${MAX_ROWS} at a time: split the file and import each part.` };
  return { rows, problem: null };
}

// ---- horses ----
export type HorseRow = { name: string; barnName: string | null; breed: string | null; sex: string | null; color: string | null; foalYear: number | null };
export function checkHorses(text: string, existing: string[], thisYear: number): { problem: string | null; rows: RowCheck<HorseRow>[] } {
  const { rows, problem } = rowsOf(text, [["name", "barn_name", "registered_name"]]);
  if (problem) return { problem, rows: [] };
  const have = new Set(existing.map((n) => n.toLowerCase()));
  const seen = new Set<string>();
  return {
    problem: null,
    rows: rows.map((r, i) => {
      const errors: string[] = [];
      const call = pick(r, "name", "barn_name");
      const reg = pick(r, "registered_name", "registered");
      const name = (reg || call).slice(0, 200);
      const sexIn = pick(r, "sex", "gender").toLowerCase();
      const yearIn = pick(r, "foal_year", "year_foaled", "foaled", "year");
      const year = yearIn ? Number(yearIn) : null;
      if (!name) errors.push("Needs a name.");
      if (name.length > 120) errors.push("Name is over 120 letters.");
      if (call.length > 60 && reg) errors.push("Barn name is over 60 letters.");
      if (sexIn && !SEXES.includes(sexIn)) errors.push(`Sex should be one of: ${SEXES.join(", ")}.`);
      if (year !== null && (!Number.isInteger(year) || year < 1950 || year > thisYear)) errors.push(`Foal year should be a year from 1950 to ${thisYear}.`);
      const breed = pick(r, "breed"), color = pick(r, "color", "colour");
      if (breed.length > 60) errors.push("Breed is over 60 letters.");
      if (color.length > 40) errors.push("Color is over 40 letters.");
      const key = (call || name).toLowerCase();
      if (key && have.has(key)) errors.push("You already have a horse with this name.");
      else if (key && seen.has(key)) errors.push("This name is in the file twice.");
      seen.add(key);
      const ok = errors.length === 0;
      return {
        line: i + 2, ok, errors,
        show: [call || name, reg && call ? reg : "", breed, sexIn, color, yearIn],
        value: ok ? { name, barnName: reg && call && call !== reg ? call : null, breed: breed || null, sex: sexIn || null, color: color || null, foalYear: year } : null,
      };
    }),
  };
}

// ---- health records ----
export type KindRef = { kind: string; areaCode: string; name: string };
export type HorseRef = { id: string; names: string[] };
export type HealthRow = { animalId: string; areaCode: string; kind: string; date: string; title: string; details: string | null };

/** Matches "Coggins", "coggins test", "coggins" etc. to a record kind. */
export function matchKind(input: string, kinds: KindRef[]): KindRef | null {
  const n = input.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!n) return null;
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return kinds.find((k) => clean(k.name) === n || clean(k.kind) === n)
    ?? kinds.find((k) => clean(k.name).startsWith(n) || n.startsWith(clean(k.kind)))
    ?? null;
}

export function checkHealth(text: string, horses: HorseRef[], kinds: KindRef[], today: string): { problem: string | null; rows: RowCheck<HealthRow>[] } {
  const { rows, problem } = rowsOf(text, [["date"], ["horse", "horse_name"], ["kind", "type", "record"]]);
  if (problem) return { problem, rows: [] };
  const byName = new Map<string, string>();
  for (const h of horses) for (const n of h.names) if (n) byName.set(n.toLowerCase(), h.id);
  return {
    problem: null,
    rows: rows.map((r, i) => {
      const errors: string[] = [];
      const dateIn = pick(r, "date"), horseIn = pick(r, "horse", "horse_name"), kindIn = pick(r, "kind", "type", "record");
      const details = pick(r, "details", "notes", "note").slice(0, 2000);
      const date = readDate(dateIn);
      if (!date) errors.push("Date should look like 2026-03-04 or 3/4/2026.");
      else if (date > today) errors.push("Date is in the future.");
      const animalId = byName.get(horseIn.toLowerCase()) ?? null;
      if (!horseIn) errors.push("Needs the horse's name.");
      else if (!animalId) errors.push(`No horse named "${horseIn}" on your list. Add the horse first, or fix the spelling.`);
      const k = matchKind(kindIn, kinds);
      if (!k) errors.push(`"${kindIn || "(blank)"}" isn't a record kind. Try: Vaccine, Coggins test, Deworming, Farrier visit, Vet visit, Dental exam or float.`);
      const ok = errors.length === 0;
      return {
        line: i + 2, ok, errors, show: [dateIn, horseIn, k?.name ?? kindIn, details],
        value: ok ? { animalId: animalId!, areaCode: k!.areaCode, kind: k!.kind, date: date!, title: k!.name, details: details || null } : null,
      };
    }),
  };
}

// ---- rides (CSV) ----
export type RideRow = { animalId: string | null; date: string; minutes: number | null; distanceM: number | null; notes: string | null };
export function checkRides(text: string, horses: HorseRef[], today: string): { problem: string | null; rows: RowCheck<RideRow>[] } {
  const { rows, problem } = rowsOf(text, [["date"]]);
  if (problem) return { problem, rows: [] };
  const byName = new Map<string, string>();
  for (const h of horses) for (const n of h.names) if (n) byName.set(n.toLowerCase(), h.id);
  return {
    problem: null,
    rows: rows.map((r, i) => {
      const errors: string[] = [];
      const dateIn = pick(r, "date"), minIn = pick(r, "minutes", "duration_minutes", "time_minutes");
      const miIn = pick(r, "distance_miles", "miles", "distance"), kmIn = pick(r, "distance_km", "km");
      const horseIn = pick(r, "horse", "horse_name"), notes = pick(r, "notes", "note", "what").slice(0, 4000);
      const date = readDate(dateIn);
      if (!date) errors.push("Date should look like 2026-03-04 or 3/4/2026.");
      else if (date > today) errors.push("Date is in the future.");
      const minutes = minIn ? Number(minIn) : null;
      if (minutes !== null && (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440)) errors.push("Minutes should be a number from 0 to 1440.");
      const miles = miIn ? Number(miIn) : null, km = kmIn ? Number(kmIn) : null;
      if ((miles !== null && (!Number.isFinite(miles) || miles < 0 || miles > 300)) || (km !== null && (!Number.isFinite(km) || km < 0 || km > 500))) errors.push("Distance should be a number (miles up to 300).");
      const animalId = horseIn ? byName.get(horseIn.toLowerCase()) ?? null : null;
      if (horseIn && !animalId) errors.push(`No horse named "${horseIn}" on your list. Leave it blank or fix the spelling.`);
      if (minutes === null && miles === null && km === null) errors.push("Needs minutes or distance.");
      const distanceM = miles !== null ? Math.round(miles * METERS_PER_MILE) : km !== null ? Math.round(km * 1000) : null;
      const ok = errors.length === 0;
      return {
        line: i + 2, ok, errors, show: [dateIn, minIn, miIn || (kmIn ? `${kmIn} km` : ""), horseIn, notes],
        value: ok ? { animalId, date: date!, minutes: minutes === null ? null : Math.round(minutes), distanceM, notes: notes || null } : null,
      };
    }),
  };
}
