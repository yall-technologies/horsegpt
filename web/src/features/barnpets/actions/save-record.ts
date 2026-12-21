"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal_id = String(form.get("animal_id") ?? "").trim();
  const pet_kind = String(form.get("pet_kind") ?? "").trim();
  if (!pet_kind) return;
  const sb = await supabaseServer();
  await sb.from("barnpets_animals").insert({ owner_id: me.userId, animal_id: animal_id || me.userId, pet_kind });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
