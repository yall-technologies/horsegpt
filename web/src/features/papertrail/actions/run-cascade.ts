"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function runRegistrationCascadeAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal = String(form.get("animal") ?? "").trim();
  if (!UUID_RE.test(animal) || animal === me.userId) return;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("lane3_registration_cascade", { p_animal: animal });
  if (error) return;
  revalidatePath("/papers");
}
