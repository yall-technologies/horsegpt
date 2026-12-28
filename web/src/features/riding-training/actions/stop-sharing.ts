"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function stopSharing(form: FormData) {
  const share = String(form.get("share") ?? "");
  const log = String(form.get("log") ?? "");
  if (!UUID.test(share)) return;
  const sb = await supabaseServer();
  await sb.from("video_shares").update({ revoked_at: new Date().toISOString() }).eq("id", share);
  revalidatePath(`/coaching/${log}`);
  revalidatePath("/coaching");
}
