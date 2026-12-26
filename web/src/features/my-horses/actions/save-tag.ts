"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import { TEXT } from "../config/limits";
import type { StoryState } from "../domain/milestone";

export async function saveTag(_: StoryState, form: FormData): Promise<StoryState> {
  const animal = String(form.get("animal") ?? "");
  const ids = (key: string) => form.getAll(key).map(String).filter((id) => ownRef(id));
  if (!ownRef(animal)) return { ok: false, message: "That horse isn't on your list any more." };
  const fresh = form.get("do") === "new-code";
  const { error } = await (await supabaseServer()).rpc("horse_tag_save", {
    p_animal: animal, p_on: form.get("on") === "on", p_note: String(form.get("note") ?? "").slice(0, TEXT.tagNote), p_contacts: ids("contact"), p_vets: ids("vet"), p_new_code: fresh,
  });
  if (error?.message.includes("Only an owner")) return { ok: false, message: "Only an owner can change the tag." };
  if (error?.message.includes("HG_OFF")) return { ok: false, message: "Tags are switched off right now." };
  if (error) return { ok: false, message: "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: fresh ? "New code made. The old tag doesn't open any more, so print this one." : "Saved." };
}
