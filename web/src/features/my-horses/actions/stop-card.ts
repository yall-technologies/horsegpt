"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";

export async function stopCard(_: StoryState, form: FormData): Promise<StoryState> {
  const id = String(form.get("card") ?? "");
  if (!ownRef(id)) return { ok: false, message: "That card is already closed." };
  const { error } = await (await supabaseServer()).rpc("horse_card_stop", { p_card: id });
  if (error) return { ok: false, message: error.message.includes("HG_NOT_FOUND") ? "That card is already closed." : "It didn't close. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Closed. The link doesn't open any more." };
}
