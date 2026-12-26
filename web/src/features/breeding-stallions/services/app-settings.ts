import "server-only";
import { cache } from "react";
import { BREEDING_SETTINGS } from "@core/policy/settings-breeding";
import { supabaseService } from "@core/supabase/service";
import { loadRows } from "@core/data/safe";
import { START_RULES, dayList, type BreedingRules } from "@/lib/breeding/dates";

type Row = { key: string; value: unknown };
type Key = keyof typeof BREEDING_SETTINGS;

/** This app's Admin settings, by name. Only the server reads them. Read once per page. */
export const appSettings = cache(async () => {
  const sb = supabaseService();
  const { rows } = sb ? await loadRows<Row>(sb.from("system_settings").select("key, value").in("key", Object.keys(BREEDING_SETTINGS))) : { rows: [] };
  const set = new Map(rows.map((r) => [r.key, r.value]));
  return {
    number: (key: Key, fallback: number) => { const v = set.get(key); return typeof v === "number" ? v : fallback; },
    text: (key: Key, fallback: string) => String(set.get(key) ?? fallback),
    on: (key: Key) => set.get(key) === true,
  };
});

/** The day counts every breeding date is worked out from. */
export const breedingRules = cache(async (): Promise<BreedingRules> => {
  const s = await appSettings();
  const r = START_RULES;
  return {
    typical: s.number("gestation_days", r.typical), early: s.number("gestation_early_days", r.early), late: s.number("gestation_late_days", r.late),
    checkDays: dayList(s.text("breeding_check_days", ""), r.checkDays), shotDays: dayList(s.text("breeding_shot_days", ""), r.shotDays),
    preFoalShotDays: s.number("breeding_pre_foal_shot_days", r.preFoalShotDays), cycleDays: s.number("heat_cycle_days", r.cycleDays), heatDays: s.number("heat_length_days", r.heatDays),
    watchDays: s.number("foal_watch_days", r.watchDays), standMinutes: s.number("foal_stand_minutes", r.standMinutes), nurseMinutes: s.number("foal_nurse_minutes", r.nurseMinutes),
    placentaMinutes: s.number("foal_placenta_minutes", r.placentaMinutes),
  };
});
