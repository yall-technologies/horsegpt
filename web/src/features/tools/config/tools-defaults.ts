// Turns the Tools settings into the shape the calculators use: live rows over the start values. Pure, unit-tested.
import { CHOICE_SETTINGS, LIST_SETTINGS, NUMBER_SETTINGS, PLACE_SETTINGS } from "./tools-settings.ts";

export type Range = { low: number; high: number };
export type WaterLoad = "rest" | "hot_or_work" | "hard" | "cold" | "pregnant" | "nursing";
export type StrideSize = "horse" | "large_pony" | "medium_pony" | "small_pony";
export type Hitch = "bumper" | "gooseneck";
export type PoleGait = "walk" | "trot" | "canter";
export type Association = "wpra" | "nbha";
export type BarrelRules = { side: number; back: number; stop: number; line: number };
/** Up to this many entries (null: any more) these places are paid, in percent. */
export type PlaceBand = { upTo: number | null; pcts: number[] };

export type ToolsRules = {
  hay: { min: number; usual: number; max: number };
  water: Record<WaterLoad, Range>;
  foaling: { early: number; due: number; late: number };
  tow: { tightPct: number } & Record<Hitch, Range>;
  tapeErrorLb: number;
  sandLbFt3: number;
  strides: { ft: Record<StrideSize, number>; landTakeoffFt: number; closeFt: number };
  poles: Record<PoleGait, Range>;
  /** Seconds added at each division line, by number of divisions. */
  splits: Record<"3" | "4" | "5", number[]>;
  barrels: Record<Association, BarrelRules>;
  nbha: { shares: Record<"3" | "4" | "5", number[]>; places: Record<"3" | "4", PlaceBand[]> };
  defaultUnits: "us" | "metric";
  stallQr: boolean;
  layoutsMax: number;
  runsMax: number;
};

const PCT_SLACK = 0.01;
const inside = (v: number, b: { min: number; max: number }) => Number.isFinite(v) && v >= b.min && v <= b.max;
const numbersIn = (text: string) => text.split(",").map((p) => (p.trim() ? Number(p) : NaN));
const isWhole = (pcts: number[]) => pcts.length > 0 && pcts.every((p) => p > 0) && Math.abs(pcts.reduce((a, b) => a + b, 0) - 100) < PCT_SLACK;

/** "0.6, 0.8" -> [0.6, 0.8]. Null when it isn't exactly the numbers asked for. */
export function numberList(raw: unknown, spec: { count: number; min: number; max: number }): number[] | null {
  if (typeof raw !== "string") return null;
  const out = numbersIn(raw);
  return out.length === spec.count && out.every((v) => inside(v, spec)) ? out : null;
}

/** "10 = 100; 15 = 60, 40; more = 50, 30, 20" -> bands. Null when a band is out of order or its percents don't add to 100. */
export function placeBands(raw: unknown): PlaceBand[] | null {
  if (typeof raw !== "string") return null;
  const bands = raw.split(";").map((part) => {
    const [head = "", tail = ""] = part.split("=");
    return { upTo: head.trim() === "more" ? null : Number(head), pcts: numbersIn(tail) };
  });
  const ok = bands.every((b, i) => {
    const last = i === bands.length - 1;
    const before = i ? bands[i - 1]?.upTo ?? 0 : 0;
    return isWhole(b.pcts) && (last ? b.upTo === null : b.upTo !== null && Number.isInteger(b.upTo) && b.upTo > before);
  });
  return ok ? bands : null;
}

export function mergeToolsRules(rows: { key: string; value: unknown }[]): ToolsRules {
  const live = new Map(rows.map((r) => [r.key, r.value]));
  const num = (k: keyof typeof NUMBER_SETTINGS) => { const v = live.get(k); return typeof v === "number" && inside(v, NUMBER_SETTINGS[k]) ? v : NUMBER_SETTINGS[k].start; };
  const list = (k: keyof typeof LIST_SETTINGS) => numberList(live.get(k), LIST_SETTINGS[k]) ?? numbersIn(LIST_SETTINGS[k].start);
  const range = (k: keyof typeof LIST_SETTINGS): Range => {
    const [a = 0, b = 0] = list(k);
    return { low: Math.min(a, b), high: Math.max(a, b) };
  };
  const shares = (k: keyof typeof LIST_SETTINGS) => { const v = list(k); return isWhole(v) ? v : numbersIn(LIST_SETTINGS[k].start); };
  const places = (k: keyof typeof PLACE_SETTINGS) => placeBands(live.get(k)) ?? placeBands(PLACE_SETTINGS[k].start) ?? [];
  const barrels = (k: keyof typeof LIST_SETTINGS): BarrelRules => { const [side = 0, back = 0, stop = 0, line = 0] = list(k); return { side, back, stop, line }; };
  const choice = (k: keyof typeof CHOICE_SETTINGS): string => {
    const v = live.get(k), spec: { start: string; of: readonly string[] } = CHOICE_SETTINGS[k];
    return typeof v === "string" && spec.of.includes(v) ? v : spec.start;
  };
  return {
    hay: { min: num("tools_hay_min_pct"), usual: num("tools_hay_usual_pct"), max: num("tools_hay_max_pct") },
    water: {
      rest: range("tools_water_rest"), hot_or_work: range("tools_water_warm"), hard: range("tools_water_hard"),
      cold: range("tools_water_cold"), pregnant: range("tools_water_pregnant"), nursing: range("tools_water_nursing"),
    },
    foaling: { early: num("tools_foal_early_days"), due: num("gestation_days"), late: num("tools_foal_late_days") },
    tow: { tightPct: num("tools_tow_tight_pct"), bumper: range("tools_tongue_bumper_pct"), gooseneck: range("tools_tongue_gooseneck_pct") },
    tapeErrorLb: num("tools_tape_error_lb"),
    sandLbFt3: num("tools_sand_lb_ft3"),
    strides: {
      ft: {
        horse: num("tools_stride_horse_ft"), large_pony: num("tools_stride_large_pony_ft"),
        medium_pony: num("tools_stride_medium_pony_ft"), small_pony: num("tools_stride_small_pony_ft"),
      },
      landTakeoffFt: num("tools_stride_land_takeoff_ft"), closeFt: num("tools_stride_close_ft"),
    },
    poles: { walk: range("tools_poles_walk_ft"), trot: range("tools_poles_trot_ft"), canter: range("tools_poles_canter_ft") },
    splits: { 3: list("tools_split_3d"), 4: list("tools_split_4d"), 5: list("tools_split_5d") },
    barrels: { wpra: barrels("tools_barrels_wpra_ft"), nbha: barrels("tools_barrels_nbha_ft") },
    nbha: {
      shares: { 3: shares("tools_nbha_share_3d"), 4: shares("tools_nbha_share_4d"), 5: shares("tools_nbha_share_5d") },
      places: { 3: places("tools_nbha_places_3d"), 4: places("tools_nbha_places_4d") },
    },
    defaultUnits: choice("tools_default_units") === "metric" ? "metric" : "us",
    stallQr: choice("tools_stall_qr") === "on",
    layoutsMax: num("tools_layouts_max"),
    runsMax: num("tools_runs_max"),
  };
}

/** The published start values, before any Admin change. */
export const TOOLS_DEFAULTS: ToolsRules = mergeToolsRules([]);
