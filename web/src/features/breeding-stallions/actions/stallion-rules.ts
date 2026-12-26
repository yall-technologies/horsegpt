"use server";
import { revalidatePath } from "next/cache";
import { TEXT } from "../config/limits";
import { id, text, ticked, whole, type Result } from "../domain/form";
import { WEEK_DAYS, isTagRule } from "../domain/stallion-words";
import { refuse } from "../services/act";
import { stallionDesk } from "../services/stallion-desk";

const LAST_HOUR = 23;

/** What the public page says about him, how bookings are answered, when semen ships and who may tag his offspring page. */
export async function saveStallionRules(_: Result, f: FormData): Promise<Result> {
  const animal = id(f, "stallion"), sb = await stallionDesk(animal);
  if (!sb) return refuse("Only the stallion's side can change this.");
  const hour = whole(f, "order_cutoff_hour", 0, LAST_HOUR), rule = String(f.get("offspring_tag_rule") ?? "anyone");
  if (Number.isNaN(hour) || !isTagRule(rule)) return refuse("Pick one of the choices.");
  const picked = new Set(f.getAll("collection_days").map(String));
  const row = {
    about: text(f, "about", TEXT.about), mare_needs: text(f, "mare_needs", TEXT.note), shipping_note: text(f, "shipping_note", TEXT.note), order_cutoff_hour: hour,
    collection_days: WEEK_DAYS.filter(([k]) => picked.has(k)).map(([k]) => k), instant_booking: ticked(f, "instant_booking"), needs_contract: ticked(f, "needs_contract"), offspring_tag_rule: rule,
  };
  // Update first: only the horse itself makes a new row, and a manager may change one that is there.
  const up = await sb.from("stallion_details").update(row).eq("animal_id", animal).select("animal_id");
  const made = !up.error && !up.data?.length ? await sb.from("stallion_details").insert({ animal_id: animal, ...row }) : up;
  if (made.error) return refuse("That didn't save. Only his owner, an editor or his manager can change it.");
  revalidatePath("/breeding", "layout"); revalidatePath("/stallions", "layout");
  return { ok: true, message: "Saved." };
}
