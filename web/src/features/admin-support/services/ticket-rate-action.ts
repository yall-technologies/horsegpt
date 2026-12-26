"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { isId, RATING_WORD } from "../domain/desk-view";

const NOTE_MAX = 500;

/** The member says how support did on a closed message. */
export async function rateTicketAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await getMe())) return { error: "Sign in again, then send." };
  const id = String(f.get("id") ?? "");
  const rating = String(f.get("rating") ?? "");
  const note = String(f.get("note") ?? "").trim().slice(0, NOTE_MAX);
  if (!isId(id)) return { error: "Reload the page and try again." };
  if (!(rating in RATING_WORD)) return { error: "Pick Good, Okay or Bad." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("support_rate", { p_ticket: id, p_rating: rating, p_note: note || null });
  if (error) {
    return { error: error.message.includes("HG_NOT_OPEN") ? "This message can't be rated anymore." : "That didn't send. Check your signal and try again." };
  }
  revalidatePath(`/support/${id}`);
  return { done: "Thank you. We got your answer." };
}
