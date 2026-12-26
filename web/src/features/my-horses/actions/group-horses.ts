"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import { TEXT } from "../config/limits";
import { listRefused } from "../domain/horse-list";
import type { StoryState } from "../domain/milestone";

type Done = NonNullable<StoryState>;

/** Puts horses in one of my groups, or takes them out. A new name makes the group first. */
export async function groupHorses(animals: string[], group: { id?: string; name?: string }, take: "in" | "out"): Promise<Done> {
  const horses = animals.filter((id) => ownRef(id));
  if (!horses.length) return { ok: false, message: "Pick at least one horse first." };
  const sb = await supabaseServer();
  let list = group.id && ownRef(group.id) ? group.id : null;
  if (!list) {
    const name = (group.name ?? "").replace(/\s+/g, " ").trim().slice(0, TEXT.groupName);
    if (!name) return { ok: false, message: "Pick a group, or type a name for a new one." };
    const made = await sb.from("horse_lists").insert({ kind: "group", name }).select("id").single();
    if (made.error) return { ok: false, message: listRefused(made.error.message, "group") };
    list = made.data.id as string;
  }
  const items = sb.from("horse_list_items");
  const { error } = take === "in" ? await items.upsert(horses.map((animal_id) => ({ list_id: list, animal_id })), { onConflict: "list_id,animal_id", ignoreDuplicates: true })
    : await items.delete().eq("list_id", list).in("animal_id", horses);
  if (error) return { ok: false, message: "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  const many = `${horses.length} ${horses.length === 1 ? "horse" : "horses"}`;
  return { ok: true, message: take === "in" ? `${many} in the group.` : `${many} taken out of the group.` };
}
