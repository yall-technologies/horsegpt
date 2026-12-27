import "server-only";
import { supabaseService } from "@core/supabase/service";
import { SETTINGS } from "./settings";
import { SettingMissing, liveValues, readGroups, switchIn, textIn, type Live } from "./live-values";

// Live values of settings, read from horsegpt.system_settings (the admin panel writes them, logged to
// audit_log). Code holds no copy of the values: a missing row or a value outside the registry's outer bounds
// stops the caller with SettingMissing, never a silent default. Cached briefly; an admin save clears it here.
type Settings = typeof SETTINGS;
export type NumberSetting = { [K in keyof Settings]: Settings[K]["kind"] extends "integer" | "number" ? K : never }[keyof Settings];

export type TextSetting = { [K in keyof Settings]: Settings[K]["kind"] extends "text" ? K : never }[keyof Settings];
export type SwitchSetting = { [K in keyof Settings]: Settings[K]["kind"] extends "boolean" ? K : never }[keyof Settings];
export type TableSetting = { [K in keyof Settings]: Settings[K]["kind"] extends "json" ? K : never }[keyof Settings];

const CACHE_MS = 30_000;
let cache: { at: number; values: Live } | null = null;

export { SettingMissing };

async function load(): Promise<Live> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.values;
  const sb = supabaseService();
  if (!sb) throw new SettingMissing("settings: no server key");
  const reads = await Promise.all(readGroups(Object.keys(SETTINGS)).map((keys) => sb.from("system_settings").select("key, value").in("key", keys)));
  const failed = reads.find((r) => r.error);
  if (failed?.error) throw new SettingMissing(`settings: ${failed.error.message}`);
  const values = liveValues(reads.flatMap((r) => (r.data ?? []) as { key: string; value: unknown }[]));
  cache = { at: Date.now(), values };
  return values;
}

// Bounds-checked read of several number settings at once.
export async function liveNumbers<K extends NumberSetting>(keys: readonly K[]): Promise<Record<K, number>> {
  const values = await load();
  const out = {} as Record<K, number>;
  for (const k of keys) {
    const v = values.get(k);
    const spec = SETTINGS[k] as { min?: number; max?: number };
    if (typeof v !== "number") throw new SettingMissing(`setting ${k} is missing`);
    if ((spec.min !== undefined && v < spec.min) || (spec.max !== undefined && v > spec.max)) throw new SettingMissing(`setting ${k} is outside its bounds`);
    out[k] = v;
  }
  return out;
}

/** One text setting. Empty when Admin cleared it; a missing row stops the caller. */
export async function liveText(key: TextSetting): Promise<string> {
  return textIn(await load(), key);
}

/** One on/off setting. */
export async function liveSwitch(key: SwitchSetting): Promise<boolean> {
  return switchIn(await load(), key);
}

/** One table setting, as saved. The caller checks its shape. */
export async function liveTable(key: TableSetting): Promise<unknown> {
  return (await load()).get(key) ?? null;
}

export function forgetLiveSettings() { cache = null; }
