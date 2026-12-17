"use server";
import { revalidatePath } from "next/cache";
import { isAreaSlug } from "@/lib/areas";
import { supabaseServer } from "@/lib/supabase/server";

export type SuggestResult = { ok: boolean; message: string };
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";

export async function addSuggestionAction(_: SuggestResult | null, f: FormData): Promise<SuggestResult> {
  try {
    const area = String(f.get("area") ?? "");
    const body = String(f.get("body") ?? "").trim().slice(0, 500);
    if (!isAreaSlug(area)) return { ok: false, message: "Reload the page and try again." };
    if (body.length < 3) return { ok: false, message: "Write your suggestion in a sentence or two." };
    const sb = await supabaseServer();
    const { error } = await sb.from("area_suggestions").insert({ area, body });
    if (error) return { ok: false, message: /does not exist|schema cache/i.test(error.message) ? "Suggestions aren't switched on yet." : "Your suggestion didn't save. Try again." };
    revalidatePath(`/areas/${area}`);
    return { ok: true, message: "Thanks. Your suggestion is posted." };
  } catch { return { ok: false, message: OFFLINE }; }
}

// value 1 = up, -1 = down, 0 = take my vote back. One vote per member per suggestion.
export async function voteSuggestionAction(id: string, value: number, area: string): Promise<SuggestResult> {
  try {
    if (!isUuid(id) || ![1, -1, 0].includes(value)) return { ok: false, message: "Reload the page and try again." };
    const sb = await supabaseServer();
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) return { ok: false, message: "Sign in again." };
    const { error } = value === 0
      ? await sb.from("area_suggestion_votes").delete().eq("suggestion_id", id).eq("voter_id", auth.user.id)
      : await sb.from("area_suggestion_votes").upsert({ suggestion_id: id, voter_id: auth.user.id, value, updated_at: new Date().toISOString() });
    if (error) return { ok: false, message: "Your vote didn't save. Try again." };
    if (isAreaSlug(area)) revalidatePath(`/areas/${area}`);
    return { ok: true, message: "Vote saved." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function deleteSuggestionAction(id: string, area: string): Promise<SuggestResult> {
  try {
    if (!isUuid(id)) return { ok: false, message: "Reload the page and try again." };
    const sb = await supabaseServer();
    const { error } = await sb.from("area_suggestions").delete().eq("id", id);
    if (error) return { ok: false, message: "It didn't delete. Try again." };
    if (isAreaSlug(area)) revalidatePath(`/areas/${area}`);
    return { ok: true, message: "Removed." };
  } catch { return { ok: false, message: OFFLINE }; }
}
