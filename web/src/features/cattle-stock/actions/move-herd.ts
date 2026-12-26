"use server";
import { getTz } from "@core/config/tz";
import { isYmd, todayIn } from "@/lib/care-dates";
import { TEXT } from "../config/limits";
import { change } from "../data/call";
import { id, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function moveHerdAction(_: FormResult, f: FormData): Promise<FormResult> {
  const herd = id(f, "herd"), place = text(f, "place", TEXT.place), on = text(f, "day");
  if (!herd) return say(false, "Pick the herd.");
  if (!place) return say(false, "Type where they went.");
  return after(await change("stock_herd_move", { p_herd: herd, p_place: place, p_on: isYmd(on) ? on : todayIn(await getTz()) }), `Moved to ${place}.`);
}
