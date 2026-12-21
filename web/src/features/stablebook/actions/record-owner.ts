"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function recordOwnerAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal = String(form.get("animal") ?? "").trim();
  const name = String(form.get("owner") ?? "").trim();
  if (!name || !UUID_RE.test(animal) || animal === me.userId) return;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("stablebook_record_owner", {
    p_animal: animal, p_owner_name: name, p_started: null, p_source: "papers",
  });
  if (error) return;
  revalidatePath("/horses");
}
