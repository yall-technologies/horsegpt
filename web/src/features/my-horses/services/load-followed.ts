import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { MyHorse } from "@/lib/data/horses";
import { LIST } from "../config/limits";

/** Horses I follow that I'm still allowed to see. */
export async function followedHorses(me: string): Promise<Loaded<MyHorse>> {
  const sb = await supabaseServer();
  const f = await loadRows<{ target_id: string }>(sb.from("follows").select("target_id").eq("follower", me).eq("target_kind", "animal").order("created_at", { ascending: false }).limit(LIST.follows));
  if (!f.rows.length) return { rows: [], state: f.state };
  return loadRows<MyHorse>(sb.from("animals").select("id,name,barn_name,breed,sex,color,foal_year,registry_ref,sale_status,photo_path").in("id", f.rows.map((r) => r.target_id)).is("hidden_at", null).order("name"));
}
