"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const brand_label = String(form.get("brand_label") ?? "").trim();
  const animal_id = String(form.get("animal_id") ?? "").trim();
  if (!brand_label) return;
  const sb = await supabaseServer();
  await sb.from("brandbook_marks").insert({ owner_id: me.userId, brand_label, animal_id: animal_id || me.userId });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
