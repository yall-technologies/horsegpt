"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a barn pet." };
  const animal_id = String(form.get("animal_id") ?? "").trim();
  const pet_kind = String(form.get("pet_kind") ?? "").trim();
  if (!pet_kind || !UUID_RE.test(animal_id) || animal_id === me.userId) {
    return { ok: false, error: "Enter a valid horse UUID and pet kind." };
  }
  const sb = await supabaseServer();
  const { data: owned, error: ownErr } = await sb.from("animals").select("id").eq("id", animal_id).eq("owner_id", me.userId).maybeSingle();
  if (ownErr) return { ok: false, error: saidError(ownErr) };
  if (!owned) return { ok: false, error: "Horse not found on your account." };
  const { error } = await sb.from("barnpets_animals").insert({ owner_id: me.userId, animal_id, pet_kind });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/pets");
  return { ok: true };
}
