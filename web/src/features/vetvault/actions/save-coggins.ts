"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { addCareRecord } from "@/lib/data/care";
import { cogginsExpiry, cogginsProblem } from "@/lib/vaccines";
import { kindOf } from "@/lib/care-kinds";
import { COGGINS_RESULTS } from "../config/coggins";
import { isRecordDate } from "../config/record-date";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveCogginsResult = { ok: boolean; error?: string };

export async function saveCogginsAction(form: FormData): Promise<SaveCogginsResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first" };
  const animal = String(form.get("animal") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  const photo = String(form.get("photo") ?? "").trim();
  const date = String(form.get("date") ?? "").trim();
  const result = COGGINS_RESULTS.find((r) => r === form.get("result"));
  const kind = kindOf("coggins");
  if (!kind || !result || !title || !isRecordDate(date) || !UUID_RE.test(animal) || animal === me.userId) {
    return { ok: false, error: "Pick a horse, then add the title, test date and result." };
  }
  const sb = await supabaseServer();
  const { data: owned, error: ownError } = await sb.from("animals").select("id").eq("id", animal).eq("owner_id", me.userId).maybeSingle();
  if (ownError) return { ok: false, error: ownError.message };
  if (!owned) return { ok: false, error: "Horse not found on your account." };
  const saved = await addCareRecord({
    animalId: animal, area: kind.area, kind: kind.key, title, date, details: { result, ...(photo ? { filePath: photo } : {}) },
    // Only a clear test gets a good-until date and a reminder to retest.
    ...(cogginsProblem(result) ? {} : { nextDueOn: cogginsExpiry(date) }),
  });
  if (!saved.ok) return { ok: false, error: saved.error };
  revalidatePath("/vet/vault");
  return { ok: true };
}
