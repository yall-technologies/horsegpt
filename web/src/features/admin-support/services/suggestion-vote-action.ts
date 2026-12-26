"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { isId } from "../domain/suggestion-answer";

/** Vote up, or take the vote back. One vote per member per suggestion. */
export async function suggestionVoteAction(id: string, up: boolean): Promise<boolean> {
  if (!isId(id)) return false;
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return false;
  const { error } = up
    ? await sb.from("area_suggestion_votes").upsert({ suggestion_id: id, voter_id: auth.user.id, value: 1, updated_at: new Date().toISOString() })
    : await sb.from("area_suggestion_votes").delete().eq("suggestion_id", id).eq("voter_id", auth.user.id);
  if (!error) revalidatePath("/suggestions");
  return !error;
}
