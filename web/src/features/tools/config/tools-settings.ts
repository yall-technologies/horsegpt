// Tools: every number behind the calculators, with its starting value, its limits and the published source it came from.
// The live values are Admin settings with the same keys (system_settings); a missing or odd row keeps the start value here.
// A published formula itself (weight tape, breed formulas) stays in domain/, next to its source.

/** One number. */
export const NUMBER_SETTINGS = {
  // Hay, percent of body weight a day: University of Minnesota Extension and NRC 2007.
  tools_hay_min_pct: { start: 1.5, min: 0.5, max: 4 },
  tools_hay_usual_pct: { start: 2, min: 0.5, max: 4 },
  tools_hay_max_pct: { start: 2.5, min: 0.5, max: 4 },
  // Days in foal: eXtension HorseQuest, management of the pregnant mare (335 to 340 on average, 320 to 370 normal). Shared with Breeding.
  gestation_days: { start: 340, min: 300, max: 400 },
  tools_foal_early_days: { start: 320, min: 280, max: 340 },
  tools_foal_late_days: { start: 370, min: 340, max: 420 },
  tools_tow_tight_pct: { start: 90, min: 50, max: 100 },
  // eXtension HorseQuest: a tape reading can be off by up to 100 lb either way.
  tools_tape_error_lb: { start: 100, min: 1, max: 500 },
  // Engineering ToolBox, dirt and mud densities: dry sand 97 lb a cubic foot (wet 119).
  tools_sand_lb_ft3: { start: 97, min: 40, max: 200 },
  // USHJA course distances: 12 ft stride, 6 ft landing, 6 ft take-off. Pony strides: Ohio 4-H over fences guidelines.
  tools_stride_horse_ft: { start: 12, min: 6, max: 20 },
  tools_stride_large_pony_ft: { start: 11, min: 5, max: 20 },
  tools_stride_medium_pony_ft: { start: 10, min: 5, max: 20 },
  tools_stride_small_pony_ft: { start: 9, min: 4, max: 20 },
  tools_stride_land_takeoff_ft: { start: 12, min: 0, max: 30 },
  tools_stride_close_ft: { start: 1.5, min: 0.1, max: 5 },
  tools_layouts_max: { start: 200, min: 1, max: 1000 },
  tools_runs_max: { start: 500, min: 10, max: 5000 },
} as const;

/** A short list of numbers, typed with commas on the admin panel. */
export const LIST_SETTINGS = {
  // US gallons per 100 lb of horse a day, low and high: NRC 2007 table for a 1,000 lb horse, in University of Tennessee Extension SP794.
  tools_water_rest: { start: "0.6, 0.8", count: 2, min: 0.1, max: 10 },
  tools_water_warm: { start: "1, 1.4", count: 2, min: 0.1, max: 10 },
  tools_water_hard: { start: "1.9, 2.4", count: 2, min: 0.1, max: 10 },
  tools_water_cold: { start: "1, 1.3", count: 2, min: 0.1, max: 10 },
  tools_water_pregnant: { start: "0.7, 0.9", count: 2, min: 0.1, max: 10 },
  tools_water_nursing: { start: "1.4, 2.1", count: 2, min: 0.1, max: 10 },
  // Percent of the loaded trailer that sits on the truck. AQHA safe hauling: bumper 10 to 15, gooseneck about 25.
  tools_tongue_bumper_pct: { start: "10, 15", count: 2, min: 1, max: 50 },
  tools_tongue_gooseneck_pct: { start: "20, 25", count: 2, min: 1, max: 50 },
  // Ground poles, feet apart: walk and trot from USHJA, canter from Horse Illustrated.
  tools_poles_walk_ft: { start: "2.5, 3.25", count: 2, min: 1, max: 20 },
  tools_poles_trot_ft: { start: "4, 4.75", count: 2, min: 1, max: 20 },
  tools_poles_canter_ft: { start: "9, 11", count: 2, min: 1, max: 20 },
  // Seconds between divisions: NBHA payout rules.
  tools_split_3d: { start: "1, 1", count: 2, min: 0.1, max: 5 },
  tools_split_4d: { start: "0.5, 0.5, 0.5", count: 3, min: 0.1, max: 5 },
  tools_split_5d: { start: "0.5, 0.5, 0.5, 0.5", count: 4, min: 0.1, max: 5 },
  // Feet: barrels 1 and 2 to the side fence, barrel 3 to the back fence, score line to the end fence, score line to the
  // first barrel; 0 when the association sets none. WPRA rulebook 2025, 12.11.1; NBHA course rules.
  tools_barrels_wpra_ft: { start: "18, 25, 70, 0", count: 4, min: 0, max: 300 },
  tools_barrels_nbha_ft: { start: "15, 30, 0, 30", count: 4, min: 0, max: 300 },
  // Each division's share of the jackpot, percent: NBHA standard payout.
  tools_nbha_share_3d: { start: "50, 30, 20", count: 3, min: 1, max: 100 },
  tools_nbha_share_4d: { start: "35, 30, 20, 15", count: 4, min: 1, max: 100 },
  tools_nbha_share_5d: { start: "30, 25, 20, 15, 10", count: 5, min: 1, max: 100 },
} as const;

/** NBHA standard places paid by number of entries: "up to = percents", bands split by semicolons, "more" for the last one. */
export const PLACE_SETTINGS = {
  tools_nbha_places_3d: { start: "10 = 100; 15 = 60, 40; 30 = 50, 30, 20; 60 = 40, 30, 20, 10; 90 = 30, 25, 20, 15, 10; 120 = 28, 22, 18, 14, 10, 8; 150 = 26, 20, 15, 12, 10, 9, 8; 180 = 24, 18, 15, 12, 10, 8, 7, 6; 210 = 22, 16, 14, 12, 10, 8, 7, 6, 5; more = 20, 15, 13, 11, 10, 8, 6.5, 6, 5.5, 5" },
  tools_nbha_places_4d: { start: "12 = 100; 20 = 60, 40; 40 = 50, 30, 20; 80 = 40, 30, 20, 10; 120 = 30, 25, 20, 15, 10; 160 = 28, 22, 18, 14, 10, 8; 200 = 26, 20, 15, 12, 10, 9, 8; more = 24, 18, 15, 12, 10, 8, 7, 6" },
} as const;

/** One word from a short list. */
export const CHOICE_SETTINGS = {
  tools_default_units: { start: "us", of: ["us", "metric"] },
  tools_stall_qr: { start: "on", of: ["on", "off"] },
} as const;

export const TOOLS_SETTING_KEYS: string[] = [NUMBER_SETTINGS, LIST_SETTINGS, PLACE_SETTINGS, CHOICE_SETTINGS].flatMap((g) => Object.keys(g));
