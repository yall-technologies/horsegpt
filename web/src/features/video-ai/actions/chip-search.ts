"use server";
import { findByNumber, type ChipHit } from "../data/identify";
import { cleanChip, str } from "../domain/form";
import { CHIP, ID_MAX } from "../domain/units";

export type ChipState = { ok: boolean; message: string; number: string; hits: ChipHit[] } | null;

export async function chipSearchAction(_: ChipState, f: FormData): Promise<ChipState> {
  const number = cleanChip(str(f, "chip", ID_MAX));
  if (number.length < CHIP.min) return { ok: false, message: "Type the number from the chip reader or the sticker. Horse chips are usually 15 digits.", number, hits: [] };
  if (number.length > CHIP.max) return { ok: false, message: "That number is too long for a microchip. Check it and try again.", number, hits: [] };
  const r = await findByNumber(number);
  if (!r.ok) return { ok: false, message: r.error, number, hits: [] };
  const shape = /^\d{15}$/.test(number) ? "" : " Most horse chips are 15 digits, so check the number too.";
  if (!r.hits.length) return { ok: true, message: `No horse you can see on HorseGPT has chip ${number}.${shape}`, number, hits: [] };
  return { ok: true, message: `Found ${r.hits.length === 1 ? "1 horse" : `${r.hits.length} horses`} with chip ${number}.`, number, hits: r.hits };
}
