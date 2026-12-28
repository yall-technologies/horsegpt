"use server";
import { isYmd } from "@/lib/care-dates";
import { TEXT, WIDE } from "../config/limits";
import { change } from "../data/call";
import { id, say, text, whole, type FormResult } from "../domain/form";
import { after } from "../services/after";
import { BAD_DAY, dayOf } from "../data/log-target";

const STEPS = new Set(["bred", "check", "birth", "loss"]);
export async function logBreedingAction(_: FormResult, f: FormData): Promise<FormResult> {
  const stock = id(f, "id"), day = await dayOf(f), step = text(f, "step"), weight = whole(f, "calf_weight", 1, WIDE.weight), due = text(f, "due_on"), carrying = text(f, "carrying");
  if (!stock) return say(false, "Pick the mother.");
  if (!day) return say(false, BAD_DAY);
  if (!STEPS.has(step)) return say(false, "Pick what happened.");
  if (step === "check" && carrying !== "yes" && carrying !== "no") return say(false, "Say if she is carrying or not.");
  if (Number.isNaN(weight)) return say(false, `Birth weight is in pounds, 1 to ${WIDE.weight.toLocaleString("en-US")}.`);
  const sire = id(f, "sire");
  const r = await change<string>("stock_breeding_add", { p_stock: stock, p: { step, on_date: day, sire_id: sire, sire_name: sire ? null : text(f, "sire_name", TEXT.name), carrying: step === "check" ? carrying === "yes" : null, due_on: isYmd(due) ? due : null, ease: text(f, "ease"),
    calf_tag: text(f, "calf_tag", TEXT.tag), calf_sex: text(f, "calf_sex"), calf_color: text(f, "calf_color", TEXT.word), calf_weight: weight, notes: text(f, "notes", TEXT.body) } });
  return after(r, step === "birth" && text(f, "calf_tag") ? "Saved, and the young one is on your list." : "Saved.");
}
