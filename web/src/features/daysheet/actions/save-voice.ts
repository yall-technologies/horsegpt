"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveVoiceResult = { ok: boolean; error?: string };

export async function saveVoiceAction(transcript: string): Promise<SaveVoiceResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first" };
  const clean = transcript.trim();
  if (!clean) return { ok: false, error: "Enter a note before saving." };
  const sb = await supabaseServer();
  const { error } = await sb.from("daysheet_voice_logs").insert({
    owner_id: me.userId,
    transcript: clean,
    recording: false,
    status: "saved",
  });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/today/sheet");
  return { ok: true };
}
