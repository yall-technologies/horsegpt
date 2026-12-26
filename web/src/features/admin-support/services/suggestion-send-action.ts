"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { isAreaSlug } from "@/lib/areas";
import { isMissing } from "@core/data/safe";
import { SUGGESTION_MAX, SUGGESTION_MIN } from "../domain/suggestion-board";

export type SendResult = { ok: boolean; message: string };

export async function suggestionSendAction(f: FormData): Promise<SendResult> {
  const area = String(f.get("area") ?? "");
  const body = String(f.get("body") ?? "").trim().slice(0, SUGGESTION_MAX);
  if (!isAreaSlug(area)) return { ok: false, message: "Pick what it is about." };
  if (body.length < SUGGESTION_MIN) return { ok: false, message: "Write your suggestion in a sentence or two." };
  const sb = await supabaseServer();
  const { error } = await sb.from("area_suggestions").insert({ area, body });
  if (error) {
    if (/HG_LIMIT/.test(error.message)) return { ok: false, message: "That is all the suggestions for today. Send this one tomorrow." };
    return { ok: false, message: isMissing(error) ? "Suggestions aren't switched on yet." : "Your suggestion didn't save. Try again." };
  }
  revalidatePath("/suggestions");
  return { ok: true, message: "Thanks. Your suggestion is posted." };
}
