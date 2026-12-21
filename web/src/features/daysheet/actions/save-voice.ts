"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function saveVoiceAction(transcript: string) {
  const me = await getMe();
  if (!me) return;
  const clean = transcript.trim();
  if (!clean) return;
  const sb = await supabaseServer();
  const { error } = await sb.from("daysheet_voice_logs").insert({
    owner_id: me.userId, transcript: clean, recording: false, status: "saved",
  });
  if (error) return;
  revalidatePath("/today/sheet");
}
