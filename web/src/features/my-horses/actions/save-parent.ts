"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";
import { cannotBe, cleanName, readPick } from "../domain/parent-choice";
import { isPath, sideOf } from "../domain/pedigree";
import { PEDIGREE } from "../config/limits";
import { editable } from "../services/editable";
import { lockedWords } from "../domain/lock-words";

const FACTS = "id,name,sex,foal_year";
const FAILED = "It didn't save. Check your signal and try again.";

/** Puts one ancestor on a horse: a horse in HorseGPT, a registry record, or only a name. */
export async function saveParent(_: StoryState, form: FormData): Promise<StoryState> {
  const id = String(form.get("animal") ?? "");
  const path = String(form.get("path") ?? "");
  const pick = readPick(String(form.get("ref") ?? ""));
  let name = cleanName(String(form.get("name") ?? ""));
  if (!isPath(path, PEDIGREE.stored) || !pick) return { ok: false, message: "Pick which ancestor this is first." };
  const sb = await editable(id);
  if (!sb) return { ok: false, message: "Only this horse's owners and people with Can edit can change its pedigree." };
  if (pick.animal) {
    const { data } = await (await supabaseServer()).from("animals").select(FACTS).in("id", [id, pick.animal]);
    const rows = (data ?? []) as { id: string; name: string; sex: string | null; foal_year: number | null }[];
    const child = rows.find((h) => h.id === id);
    const parent = rows.find((h) => h.id === pick.animal);
    if (!child || !parent) return { ok: false, message: "That horse isn't one you can see any more. Search again." };
    const no = cannotBe(path.endsWith("S") ? "S" : "D", child, parent);
    if (no) return { ok: false, message: no };
    const { data: loop } = await sb.from("animal_parentage").select("side").eq("animal_id", pick.animal).eq("parent_animal_id", id).limit(1);
    if (loop?.length) return { ok: false, message: `${parent.name} is listed as this horse's own foal, so it can't be the parent too.` };
    name = parent.name;
  }
  if (!name) return { ok: false, message: "Type the horse's name." };
  const tie = { parent_animal_id: pick.animal, parent_registry_id: pick.registry, parent_name: name, source: "user", source_ref: null };
  const side = sideOf(path);
  const { data: had, error: failed } = await sb.from("animal_parentage").update(tie).eq("animal_id", id).eq("side", side).select("side");
  if (failed) return { ok: false, message: lockedWords(failed.message) ?? FAILED };
  if (!had?.length) {
    const { error } = await sb.from("animal_parentage").insert({ animal_id: id, side, ...tie });
    if (error) return { ok: false, message: lockedWords(error.message) ?? FAILED };
  }
  // The sire and dam boxes on the horse itself say the same thing, and the horse's history keeps what was there.
  if (side === "sire" || side === "dam") {
    const { data, error } = await sb.from("animals").update({ [side]: name }).eq("id", id).select("id");
    if (error || !data?.length) return { ok: false, message: "The pedigree saved, but the name on the horse didn't change. Save it again." };
  }
  revalidatePath("/horses", "layout");
  return { ok: true, message: `${name} saved.` };
}
