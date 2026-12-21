"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const place_label = String(form.get("place_label") ?? "").trim();
  if (!place_label) return;
  const sb = await supabaseServer();
  await sb.from("homestead_places").insert({ owner_id: me.userId, place_label });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
