import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { birthdaysSoon, type Birthday } from "../domain/birthday";
import { storyRules } from "./story-rules";

type Mine = { id: string; name: string; barn_name: string | null };

/** Birthdays coming up among these horses, as far ahead as Admin set. */
export async function loadBirthdays(horses: Mine[], today: string): Promise<Birthday[]> {
  const { birthdayDays } = await storyRules();
  if (!birthdayDays || !horses.length) return [];
  const sb = await supabaseServer();
  const born = await loadRows<{ id: string; foaled_on: string }>(sb.from("animals").select("id,foaled_on").in("id", horses.map((h) => h.id)).not("foaled_on", "is", null));
  const day = new Map(born.rows.map((r) => [r.id, r.foaled_on]));
  return birthdaysSoon(horses.map((h) => ({ id: h.id, name: h.barn_name || h.name, foaledOn: day.get(h.id) ?? null })), today, birthdayDays);
}
