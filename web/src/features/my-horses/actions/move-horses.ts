"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import { TEXT } from "../config/limits";
import type { StoryState } from "../domain/milestone";

/** Saves where several horses live, each its own place. An empty place clears it. */
export async function moveHorses(moves: { id: string; place: string }[]): Promise<NonNullable<StoryState>> {
  const wanted = moves.filter((m) => ownRef(m.id));
  if (!wanted.length) return { ok: false, message: "Change a place first." };
  const sb = await supabaseServer();
  const done = await Promise.all(wanted.map(async ({ id, place }) => {
    const { data } = await sb.from("animals").update({ lives_at_text: place.replace(/\s+/g, " ").trim().slice(0, TEXT.place) || null, lives_at_profile_id: null }).eq("id", id).select("id");
    return Boolean(data?.length);
  }));
  const saved = done.filter(Boolean).length;
  revalidatePath("/horses", "layout");
  if (saved < wanted.length) return { ok: false, message: `${saved} of ${wanted.length} saved. Only owners and people with Can edit can move a horse.` };
  return { ok: true, message: `${saved} ${saved === 1 ? "horse" : "horses"} moved.` };
}
