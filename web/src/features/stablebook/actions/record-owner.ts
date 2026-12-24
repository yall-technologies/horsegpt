"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RecordOwnerResult = { ok: boolean; error?: string };

export async function recordOwnerAction(form: FormData): Promise<RecordOwnerResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first" };
  const animal = String(form.get("animal") ?? "").trim();
  const name = String(form.get("owner") ?? "").trim();
  if (!name || !UUID_RE.test(animal) || animal === me.userId) {
    return { ok: false, error: "Enter an owner name for a valid horse record." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("stablebook_record_owner", {
    p_animal: animal, p_owner_name: name, p_started: null, p_source: "papers",
  });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/horses");
  return { ok: true };
}
