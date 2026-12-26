"use server";
import { callName, getHorse } from "@/lib/data/care";
import { saveChip } from "../data/identify";
import { cleanChip, str, type FormResult } from "../domain/form";
import { CHIP, ID_MAX } from "../domain/units";

export async function saveChipAction(_: FormResult, f: FormData): Promise<FormResult> {
  const number = cleanChip(str(f, "chip", ID_MAX));
  const horse = await getHorse(str(f, "horse", ID_MAX));
  if (!horse) return { ok: false, message: "Pick one of your horses." };
  if (number.length < CHIP.min || number.length > CHIP.max) return { ok: false, message: "That doesn't look like a microchip number." };
  const r = await saveChip(horse.id, number);
  if (!r.ok) return { ok: false, message: r.error };
  return { ok: true, message: `Chip ${number} is now on ${callName(horse)}'s record. Only you and people who can edit the horse can see it.` };
}
