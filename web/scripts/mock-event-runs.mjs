// Test-only stand-in for horsegpt_event_runs: the small sample show, and a made-up one too long for one answer.
import { readFileSync } from "node:fs";

const { placings_barrel: SAMPLE } = JSON.parse(readFileSync(new URL("../tests/fixtures/results-read.json", import.meta.url), "utf8"));
export const LONG = { src: "barrel", ref: "long-sample", name: "Sample Long Show", start_date: "2024-06-01", end_date: null, city: null, state: null,
  discipline: "Barrel racing", results: 2101, money: null, source_url: null };
/** A show we only hold the running order of: two classes, nobody has run. */
export const DRAW = { ...LONG, ref: "draw-sample", name: "Sample Draw Show", results: 6 };
const DRAWN = ["Sample Open", "Sample Youth"].flatMap((class_name) => Array.from({ length: 3 }, (_, i) => ({
  ...SAMPLE[0], class_name, division: null, place: null, place_n: null, horse: `SAMPLE DRAWN ${i + 1}`, horse_ref: null, rider: `Sample Rider ${i + 1}`, rider_ref: null,
  time_sec: null, money: null, source_url: null,
})));
/** A show whose sheet writes codes in the division column: no times first, one with a clock reading under the winner's. */
export const CODES = { ...LONG, ref: "codes-sample", name: "Sample Codes Show", results: 4 };
const CODED = [["NT", 14.9, null], ["-", 15, null], ["SCR", null, null], ["1D", 15.1, 1]].map(([division, time_sec, place_n], i) => ({
  ...SAMPLE[0], class_name: "Sample Open", division, place: place_n && String(place_n), place_n, horse: `SAMPLE CODED ${i + 1}`, horse_ref: null, rider: `Sample Rider ${i + 1}`,
  rider_ref: null, time_sec, money: null, source_url: null,
}));
/** A weekend with a roping beside its barrel race: the roping's times are quicker and are not the show's fastest. One horse was scratched, and its sheet wrote 999 for the time. */
export const TWO_SPORTS = { ...LONG, ref: "two-sports-sample", name: "Sample Two Sports Show", results: 3 };
const BOTH = [["Sample Breakaway", 2.42], ["Sample Open", 15.2], ["Sample Open", null, "SCR"]].map(([class_name, time_sec, division = null], i) => ({
  ...SAMPLE[0], class_name, division, place: division ? "No time" : "1", place_n: division ? null : 1, horse: `SAMPLE BOTH ${i + 1}`, horse_ref: null, rider: `Sample Rider ${i + 1}`, rider_ref: null, time_sec, money: null, source_url: null,
}));
const DIVISIONS = ["1D", "2D"];
const RUNS = DIVISIONS.flatMap((division, d) => Array.from({ length: 1050 + d }, (_, i) => ({
  ...SAMPLE[0], class_name: "Sample Open", division, place: String(i + 1), place_n: i + 1, horse: `SAMPLE ${division} MOUNT ${i + 1}`, horse_ref: null,
  rider: `Sample Rider ${i + 1}`, rider_ref: null, time_sec: 15 + d + i / 1000, money: null, source_url: null,
})));
RUNS.push({ ...RUNS[0], class_name: "Sample Youth", division: null }); // the first run counts in two classes

export function eventRuns({ p_src, p_ref, p_limit, p_offset }) {
  const all = p_src !== "barrel" ? [] : p_ref === "962" ? SAMPLE.map((r) => ({ ...r, division: null })) : p_ref === LONG.ref ? RUNS : p_ref === DRAW.ref ? DRAWN : p_ref === CODES.ref ? CODED : p_ref === TWO_SPORTS.ref ? BOTH : [];
  return all.slice(p_offset, p_offset + p_limit).map((r) => ({ ...r, total: all.length }));
}

/** Test-only stand-in for horsegpt_class_rules: the long show's class, with two rules no source gives. */
export const classRules = ({ p_src, p_ref }) => (p_src === "barrel" && p_ref === LONG.ref ? [{
  class_name: "Sample Open",
  rules: [{ kind: "added_money", label: "Added money", says: "$500", source: "class name", source_url: null }, { kind: "divisions", label: "Divisions", says: "2", source: "class name", source_url: null }],
  missing: [{ kind: "entry_fee", label: "Entry fee", ask: "What does it cost to enter?" }, { kind: "payout", label: "Payout", ask: "What percent pays back, and how many places?" }],
}] : []);

/** One rider in several sports, scratched once: each line as horsegpt_results_for gives it. */
const riderLine = (discipline, place, time_sec, score = null) => ({ event_date: "2024-06-01", event_name: TWO_SPORTS.name, event_src: "barrel", event_ref: TWO_SPORTS.ref, city: null, state: null,
  class_name: `Sample ${discipline}`, discipline, go_round: null, place, time_sec, score, money: null, horse: null, horse_ref: null, rider: "Sample Rider 1", rider_ref: "two-sports-rider",
  sire: null, source_label: "Barrel results", source_url: null });
export const TWO_SPORTS_RIDER = [riderLine("Breakaway", "1", 2.42), riderLine("Barrel racing", "2", 15.2), riderLine("Barrel racing", "Out", 14.1), riderLine("Bull riding", "1", null, 81.5),
  riderLine("Bull riding", null, null, 243), riderLine("Eventing", "3", null, 29.4), riderLine("Eventing", "9", null, 51.6), riderLine("Ranch sorting", "1", 41.2),
  riderLine("Barrel racing", "1", 6.61), riderLine("Cutting", "1", null, 217.5)];
