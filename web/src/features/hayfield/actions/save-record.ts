"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a hay lot." };
  const lot_label = String(form.get("lot_label") ?? "").trim();
  if (!lot_label) return { ok: false, error: "Enter a lot label." };
  const sb = await supabaseServer();
  const { error } = await sb.from("hayfield_lots").insert({ owner_id: me.userId, lot_label });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/hay");
  return { ok: true };
}
