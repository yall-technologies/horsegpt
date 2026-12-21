"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const lot_label = String(form.get("lot_label") ?? "").trim();
  if (!lot_label) return;
  const sb = await supabaseServer();
  await sb.from("hayfield_lots").insert({ owner_id: me.userId, lot_label });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
