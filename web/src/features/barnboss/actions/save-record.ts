"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const barn_label = String(form.get("barn_label") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  if (!barn_label || !title) return;
  const sb = await supabaseServer();
  await sb.from("barnboss_chores").insert({ owner_id: me.userId, barn_label, title });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
