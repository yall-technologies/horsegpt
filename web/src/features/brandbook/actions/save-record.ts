"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a brand mark." };
  const brand_label = String(form.get("brand_label") ?? "").trim();
  const rawAnimal = String(form.get("animal_id") ?? "").trim();
  if (!brand_label) return { ok: false, error: "Enter a brand label." };
  if (rawAnimal && (!UUID_RE.test(rawAnimal) || rawAnimal === me.userId)) {
    return { ok: false, error: "Enter a valid horse UUID." };
  }
  const animal_id = rawAnimal || null;
  const sb = await supabaseServer();
  if (animal_id) {
    const { data: owned, error: ownErr } = await sb.from("animals").select("id").eq("id", animal_id).eq("owner_id", me.userId).maybeSingle();
    if (ownErr) return { ok: false, error: saidError(ownErr) };
    if (!owned) return { ok: false, error: "Horse not found on your account." };
  }
  const { error } = await sb.from("brandbook_marks").insert({ owner_id: me.userId, brand_label, animal_id });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/brands");
  return { ok: true };
}
