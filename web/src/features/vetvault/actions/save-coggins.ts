"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveCogginsResult = { ok: boolean; error?: string };

export async function saveCogginsAction(form: FormData): Promise<SaveCogginsResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first" };
  const animal = String(form.get("animal") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  const photo = String(form.get("photo") ?? "").trim();
  if (!title || !UUID_RE.test(animal) || animal === me.userId) {
    return { ok: false, error: "Enter a valid horse UUID and Coggins title." };
  }
  const sb = await supabaseServer();
  const { error: photoError } = await sb.rpc("vetvault_save_coggins_photo", {
    p_animal: animal, p_title: title, p_body: title, p_photo: photo || null,
  });
  if (photoError) return { ok: false, error: photoError.message };
  const { error: cascadeError } = await sb.rpc("lane3_coggins_cascade", { p_animal: animal });
  if (cascadeError) return { ok: false, error: cascadeError.message };
  revalidatePath("/vet/vault");
  return { ok: true };
}
