"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const stallion_id = String(form.get("stallion_id") ?? "").trim();
  const tank_label = String(form.get("tank_label") ?? "").trim();
  const straw_count = String(form.get("straw_count") ?? "").trim();
  if (!tank_label) return;
  const sb = await supabaseServer();
  await sb.from("stallionrow_tanks").insert({ owner_id: me.userId, stallion_id: stallion_id || me.userId, tank_label, straw_count: Number(straw_count || LIST.rows) });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
