"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { addCareRecord } from "@/lib/data/care";
import { kindOf } from "@/lib/care-kinds";
import { isRecordDate } from "../config/record-date";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a VetVault record." };
  const animal_id = String(form.get("animal_id") ?? "").trim();
  const kind = kindOf(String(form.get("kind") ?? "").trim());
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  const date = String(form.get("date") ?? "").trim();
  if (!kind || !title || !isRecordDate(date) || !UUID_RE.test(animal_id) || animal_id === me.userId) {
    return { ok: false, error: "Pick a horse and a kind, then add a title and a date." };
  }
  const sb = await supabaseServer();
  const { data: owned, error: ownErr } = await sb.from("animals").select("id").eq("id", animal_id).eq("owner_id", me.userId).maybeSingle();
  if (ownErr) return { ok: false, error: saidError(ownErr) };
  if (!owned) return { ok: false, error: "Horse not found on your account." };
  const saved = await addCareRecord({
    animalId: animal_id, area: kind.area, kind: kind.key, title, date, details: body ? { findings: body } : {},
  });
  if (!saved.ok) return { ok: false, error: saved.error };
  revalidatePath("/vet/vault");
  return { ok: true };
}
