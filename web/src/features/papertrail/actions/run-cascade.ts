"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function runRegistrationCascadeAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal = String(form.get("animal") ?? "").trim();
  if (!animal) return;
  const sb = await supabaseServer();
  await sb.rpc("lane3_registration_cascade", { p_animal: animal });
  revalidatePath("/papers");
}
