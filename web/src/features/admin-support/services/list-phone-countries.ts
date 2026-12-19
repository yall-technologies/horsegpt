import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { PhoneCountryRow } from "../domain/phone-country-row";

/** Every phone sign-up country, on and off, in the order the sign-in screen lists them. Admins only (row rules). */
export async function listPhoneCountries(): Promise<{ rows: PhoneCountryRow[]; error: string | null }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.schema("horsegpt").from("phone_countries")
    .select("code, name, dial, national_min, national_max, enabled, sort_order").order("sort_order");
  if (error) return { rows: [], error: error.code === "42P01" ? "The phone countries change file isn't applied yet." : "Countries couldn't load." };
  return { rows: (data ?? []) as PhoneCountryRow[], error: null };
}
