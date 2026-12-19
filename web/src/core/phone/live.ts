import "server-only";
import { supabaseService } from "@core/supabase/service";
import { US, type Country } from "./country";

// Countries phone sign-up texts right now: horsegpt.phone_countries rows that are on, in the admin's order.
// Cached briefly so a code send costs no extra round trip. If the table can't be read, only the locked
// default (US, which the database never lets anyone turn off) is offered, so a switched-off country stays off.
const CACHE_MS = 30_000;
let cache: { at: number; list: Country[] } | null = null;

type Row = { code: string; name: string; dial: string; national_min: number; national_max: number };

export async function phoneCountries(): Promise<Country[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.list;
  const sb = supabaseService();
  const { data, error } = sb
    ? await sb.from("phone_countries").select("code, name, dial, national_min, national_max").eq("enabled", true).order("sort_order")
    : { data: null, error: new Error("no server key") };
  const rows = (error ? [] : (data ?? [])) as Row[];
  const list = rows.map((r): Country => ({ code: r.code, name: r.name, dial: r.dial, national: [r.national_min, r.national_max] }));
  const safe = list.some((c) => c.code === US.code) ? list : [US, ...list];
  if (!error) cache = { at: Date.now(), list: safe };
  return safe;
}
