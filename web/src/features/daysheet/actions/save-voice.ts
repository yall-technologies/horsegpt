"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function saveVoiceAction(transcript: string) {
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  await sb.from("daysheet_voice_logs").insert({
    owner_id: me.userId, transcript, recording: false, status: "saved",
  });
  revalidatePath("/today/sheet");
}
