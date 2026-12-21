"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal_id = String(form.get("animal_id") ?? "").trim();
  const herd_label = String(form.get("herd_label") ?? "").trim();
  if (!herd_label || !UUID_RE.test(animal_id) || animal_id === me.userId) return;
  const sb = await supabaseServer();
  const { data: owned } = await sb.from("animals").select("id").eq("id", animal_id).eq("owner_id", me.userId).maybeSingle();
  if (!owned) return;
  const { error } = await sb.from("herdbook_animals").insert({ owner_id: me.userId, animal_id, herd_label });
  if (error) return;
  revalidatePath("/herd");
}
