"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const barn_label = String(form.get("barn_label") ?? "").trim();
  const note = String(form.get("note") ?? "").trim();
  if (!barn_label || !note) return;
  const sb = await supabaseServer();
  await sb.from("ranchsky_notes").insert({ owner_id: me.userId, barn_label, note });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
