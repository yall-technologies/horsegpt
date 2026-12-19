import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { liveNumbers } from "@core/policy/live";
import type { PickRow } from "../domain/pick-words";

// Horses the signed-in member can pick (S02): ones they own and ones tied to them. Other apps get this through
// My Horses' server door and pass it to HorsePicker.
export async function pickerRows(): Promise<PickRow[]> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const me = auth.user?.id;
  if (!me) return [];
  const { horse_picker_most: PICKER_MOST } = await liveNumbers(["horse_picker_most"] as const);
  const ties = await sb.from("animal_ties").select("animal_id").eq("party_user_id", me).eq("status", "active").limit(PICKER_MOST);
  const ids = Array.from(new Set(((ties.data ?? []) as { animal_id: string }[]).map((t) => t.animal_id)));
  const cols = "id,name,barn_name,breed,sex,foal_year";
  const [own, tied] = await Promise.all([
    sb.from("animals").select(cols).eq("owner_id", me).is("hidden_at", null).limit(PICKER_MOST),
    ids.length ? sb.from("animals").select(cols).in("id", ids).is("hidden_at", null).limit(PICKER_MOST) : Promise.resolve({ data: [] }),
  ]);
  type A = { id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; foal_year: number | null };
  const all = new Map<string, A>();
  for (const a of [...((own.data ?? []) as A[]), ...((tied.data ?? []) as A[])]) all.set(a.id, a);
  return [...all.values()].map((a) => ({ id: a.id, name: a.name, barnName: a.barn_name, details: [a.breed, a.sex, a.foal_year].filter(Boolean).join(" · ") }))
    .sort((x, y) => x.name.localeCompare(y.name));
}
