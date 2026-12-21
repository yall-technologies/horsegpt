"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const parcel_label = String(form.get("parcel_label") ?? "").trim();
  const kind = String(form.get("kind") ?? "").trim();
  if (!parcel_label || !kind) return;
  const sb = await supabaseServer();
  await sb.from("acrebook_parcels").insert({ owner_id: me.userId, parcel_label, kind });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
