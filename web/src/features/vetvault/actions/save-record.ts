"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_KINDS = new Set(["medical", "regimen", "feed", "coggins"]);

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a VetVault record." };
  const animal_id = String(form.get("animal_id") ?? "").trim();
  const kind = String(form.get("kind") ?? "").trim().toLowerCase();
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  if (!VALID_KINDS.has(kind) || !title || !UUID_RE.test(animal_id) || animal_id === me.userId) {
    return { ok: false, error: "Enter a valid horse UUID, kind, and title." };
  }
  const sb = await supabaseServer();
  const { data: owned, error: ownErr } = await sb.from("animals").select("id").eq("id", animal_id).eq("owner_id", me.userId).maybeSingle();
  if (ownErr) return { ok: false, error: ownErr.message };
  if (!owned) return { ok: false, error: "Horse not found on your account." };
  const { error } = await sb.from("vetvault_records").insert({ owner_id: me.userId, animal_id, kind, title, body });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/vet/vault");
  return { ok: true };
}
