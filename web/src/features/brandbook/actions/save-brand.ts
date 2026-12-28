"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { isState } from "@core/config/states";
import { isYmd } from "@/lib/care-dates";
import { id, say, text, type FormResult } from "@features/cattle-stock";
import { change } from "@features/cattle-stock/server";
import { FIELD } from "../config/limits";
import { readDrawing } from "../domain/drawing";

/** Adds a brand, or saves its details when the form names one. A renewal day also goes on the calendar. */
export async function saveBrandAction(_: FormResult, f: FormData): Promise<FormResult> {
  const brand = id(f, "id"), label = text(f, "brand_label", FIELD.label), state = text(f, "state", FIELD.state), renews = text(f, "renews_on");
  if (!label) return say(false, "Name the brand, like Rocking R.");
  if (state && !isState(state)) return say(false, "Pick the state from the list.");
  if (renews && !isYmd(renews)) return say(false, "Pick the day it has to be renewed, or leave it empty.");
  const r = await change<string>("brand_save", {
    p_id: brand, p: {
      brand_label: label, barn_id: id(f, "barn"), animal_id: id(f, "horse"), reads_as: text(f, "reads_as", FIELD.reads), sits_on: text(f, "sits_on_typed", FIELD.word) || text(f, "sits_on", FIELD.word),
      species: text(f, "species_typed", FIELD.word) || text(f, "species", FIELD.word), state, reg_number: text(f, "reg_number", FIELD.word), registered_to: text(f, "registered_to", FIELD.line), renews_on: renews || null,
      notes: text(f, "notes", FIELD.note), drawing: readDrawing(String(f.get("drawing") ?? "")), tz: await getTz(),
    },
  });
  if (!r.ok) return say(false, r.error);
  revalidatePath("/brands", "layout");
  if (brand) return say(true, "Saved.");
  redirect(`/brands/${r.id}`);
}
