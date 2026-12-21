"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const brand_label = String(form.get("brand_label") ?? "").trim();
  const rawAnimal = String(form.get("animal_id") ?? "").trim();
  if (!brand_label) return;
  if (rawAnimal && (!UUID_RE.test(rawAnimal) || rawAnimal === me.userId)) return;
  const animal_id = rawAnimal || null;
  const sb = await supabaseServer();
  if (animal_id) {
    const { data: owned } = await sb.from("animals").select("id").eq("id", animal_id).eq("owner_id", me.userId).maybeSingle();
    if (!owned) return;
  }
  const { error } = await sb.from("brandbook_marks").insert({ owner_id: me.userId, brand_label, animal_id });
  if (error) return;
  revalidatePath("/brands");
}
