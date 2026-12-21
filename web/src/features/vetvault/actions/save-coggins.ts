"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function saveCogginsAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal = String(form.get("animal") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  const photo = String(form.get("photo") ?? "").trim();
  if (!animal || !title) return;
  const sb = await supabaseServer();
  await sb.rpc("vetvault_save_coggins_photo", {
    p_animal: animal, p_title: title, p_body: title, p_photo: photo || null,
  });
  await sb.rpc("lane3_coggins_cascade", { p_animal: animal });
  revalidatePath("/vet/vault");
}
