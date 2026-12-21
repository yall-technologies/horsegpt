"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal_id = String(form.get("animal_id") ?? "").trim();
  const herd_label = String(form.get("herd_label") ?? "").trim();
  if (!herd_label) return;
  const sb = await supabaseServer();
  await sb.from("herdbook_animals").insert({ owner_id: me.userId, animal_id: animal_id || me.userId, herd_label });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
