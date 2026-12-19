"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { findDuplicate, normalizeBreed } from "@/lib/horse-names";
import { SEXES, clip } from "../domain/horse-actions-shared";
import { editableAnimal } from "../services/editable-animal";
import { BREED_TEXT, FOAL_YEAR_MIN, NAME_TEXT, NOTE_TEXT, SHORT_TEXT } from "../domain/text-limits";

export type EditState = { error?: string; saved?: boolean };


const SALE = ["not_for_sale", "for_sale", "for_lease", "sold", "leased"];


export async function updateHorse(_: EditState, form: FormData): Promise<EditState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const id = String(form.get("animal") ?? "");
  const sb = await editableAnimal(id);
  if (!sb) return { error: "Only this horse's owners and people with Can edit can change it." };
  const name = clip(form.get("name"), NAME_TEXT);
  if (!name) return { error: "Type the horse's name." };
  const yearRaw = String(form.get("foal_year") ?? "").trim();
  const year = yearRaw ? Number(yearRaw) : null;
  if (year !== null && !(Number.isInteger(year) && year >= FOAL_YEAR_MIN && year <= new Date().getFullYear() + 1)) return { error: "Type the year foaled as 4 digits, like 2019." };
  const sex = String(form.get("sex") ?? "").toLowerCase();
  const barnName = clip(form.get("barn_name"), BREED_TEXT);
  // 2.98: the same horse twice on one account (typo or second copy) is caught before it saves.
  const { data: mine } = await sb.from("animals").select("id,name,barn_name").eq("owner_id", me.userId).limit(500);
  const dup = findDuplicate(mine ?? [], name, barnName, id);
  if (dup) return { error: `You already have a horse called ${dup.barn_name || dup.name}. Use a different name, or open that horse instead.` };
  const { error } = await sb.from("animals").update({
    name, barn_name: barnName, breed: normalizeBreed(clip(form.get("breed"), BREED_TEXT)), color: clip(form.get("color"), SHORT_TEXT),
    sex: SEXES.includes(sex) ? sex : null, foal_year: year, sire: clip(form.get("sire"), NAME_TEXT), dam: clip(form.get("dam"), NAME_TEXT),
    markings: clip(form.get("markings"), NOTE_TEXT),
    ...(SALE.includes(String(form.get("sale_status"))) ? { sale_status: String(form.get("sale_status")) } : {}),
  }).eq("id", id);
  if (error) return { error: "That didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  // 2.101: on a phone the "Saved" line sat at the top of the form, under the keyboard, so a good save looked like nothing
  // happened. Go back to the horse and say so there, where the new values show.
  const back = String(form.get("back") ?? "");
  if (/^\/horses\/[^?#]+(\?[^#]*)?$/.test(back) && !back.includes("..")) {
    const [path, qs = ""] = back.split("?");
    const q = new URLSearchParams(qs); q.set("msg", "edited");
    redirect(`${path}?${q.toString()}`);
  }
  return { saved: true };
}
