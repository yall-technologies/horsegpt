"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a rescue case." };
  const title = String(form.get("title") ?? "").trim();
  if (!title) return { ok: false, error: "Enter a case title." };
  const sb = await supabaseServer();
  const { error } = await sb.from("safehaven_cases").insert({ owner_id: me.userId, title });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/rescue");
  return { ok: true };
}
