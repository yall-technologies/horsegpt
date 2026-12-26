"use server";
import { giveDose, myName } from "@/lib/data/medicine";
import { timeIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { givenLately } from "../data/medicine";
import { justGiven } from "../domain/drug-check";
import { showAgain } from "../services/show-again";
import type { AskFirst } from "./start-medicine";

export type DoseGiven = {
  eventId: string; originalAt: string; planId: string; doseNo: number; drug: string; dose: number | null; unit: string | null; everyHours: number;
  givenBy: string; givenAt: string; note: string; takeFromStock: boolean; horseId: string; sure: boolean;
};
const TWO_WEEKS_MS = 1_209_600_000, NAME_LETTERS = 60, NOTE_LETTERS = 500, DRUG_LETTERS = 120;

/** Ticks a dose as given. If somebody gave the same medicine just before, it says so first. */
export async function giveDoseAction(p: DoseGiven): Promise<AskFirst> {
  if (Number.isNaN(Date.parse(p.originalAt))) return { ok: false, message: "That dose is gone." };
  const t = Date.parse(p.givenAt), at = new Date(Number.isFinite(t) && Math.abs(t - Date.now()) < TWO_WEEKS_MS ? t : Date.now()).toISOString();
  if (!p.sure) {
    const before = justGiven(p.drug, p.everyHours, at, await givenLately(p.horseId));
    if (before) return { ok: false, ask: true, message: `${before.by ?? "Somebody"} already gave ${p.drug} at ${timeIn(before.at, await getTz())}. Giving it again now doubles the dose. Ask your vet if you aren't sure.` };
  }
  const by = p.givenBy.trim().slice(0, NAME_LETTERS) || (await myName());
  const r = await giveDose({ eventId: p.eventId, originalAt: p.originalAt, planId: p.planId, doseNo: Math.floor(p.doseNo), drug: p.drug.slice(0, DRUG_LETTERS), dose: p.dose, unit: p.unit,
    givenBy: by, givenAtIso: at, note: p.note.trim().slice(0, NOTE_LETTERS) || null, takeFromStock: p.takeFromStock });
  if (!r.ok) return { ok: false, message: r.error };
  await showAgain(p.horseId);
  return { ok: true, message: `Dose ${p.doseNo} marked given${by ? ` by ${by}` : ""}.${r.id.stock ? ` ${r.id.stock}` : ""}` };
}
