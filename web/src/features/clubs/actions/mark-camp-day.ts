"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function markCampDay(_: DeskResult, f: FormData): Promise<DeskResult> {
  const camp = id(f, "camp"), rider = id(f, "rider"), day = maybe(f, "day"), here = text(f, "here") === "yes";
  if (!camp || !rider || !day) return STALE;
  return told(await send("club_camp_mark", { p_camp: camp, p_rider: rider, p_day: day, p_here: here }, CLUB_WORDS), here ? "Marked here." : "Unmarked.", "/clubs");
}
