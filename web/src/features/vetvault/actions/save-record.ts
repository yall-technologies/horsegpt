"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal_id = String(form.get("animal_id") ?? "").trim();
  const kind = String(form.get("kind") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  if (!kind || !title || !UUID_RE.test(animal_id) || animal_id === me.userId) return;
  const sb = await supabaseServer();
  const { error } = await sb.from("vetvault_records").insert({ owner_id: me.userId, animal_id, kind, title, body });
  if (error) return;
  revalidatePath("/vet/vault");
}
