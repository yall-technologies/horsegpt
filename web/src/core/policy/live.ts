import "server-only";
import { supabaseService } from "@core/supabase/service";
import { SETTINGS } from "./settings";

// Live values of number settings, read from horsegpt.system_settings (the admin panel writes them, logged to
// audit_log). Code holds no copy of the values: a missing row or a value outside the registry's outer bounds
// stops the caller with SettingMissing, never a silent default. Cached briefly; an admin save clears it here.
type Settings = typeof SETTINGS;
export type NumberSetting = { [K in keyof Settings]: Settings[K]["kind"] extends "integer" | "number" ? K : never }[keyof Settings];

const CACHE_MS = 30_000;
let cache: { at: number; values: Map<string, number> } | null = null;

export class SettingMissing extends Error {}

async function load(): Promise<Map<string, number>> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.values;
  const sb = supabaseService();
  if (!sb) throw new SettingMissing("settings: no server key");
  const keys = (Object.keys(SETTINGS) as (keyof Settings)[]).filter((k) => SETTINGS[k].kind === "integer" || SETTINGS[k].kind === "number");
  const { data, error } = await sb.from("system_settings").select("key, value").in("key", keys);
  if (error) throw new SettingMissing(`settings: ${error.message}`);
  const values = new Map<string, number>();
  for (const r of (data ?? []) as { key: string; value: unknown }[]) if (typeof r.value === "number") values.set(r.key, r.value);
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
    if (v === undefined) throw new SettingMissing(`setting ${k} is missing`);
    if ((spec.min !== undefined && v < spec.min) || (spec.max !== undefined && v > spec.max)) throw new SettingMissing(`setting ${k} is outside its bounds`);
    out[k] = v;
  }
  return out;
}

export function forgetLiveSettings() { cache = null; }
