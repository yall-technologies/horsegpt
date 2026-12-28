"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text, ticked } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

/** Asks for a place, or gives one up. */
export async function joinCamp(_: DeskResult, f: FormData): Promise<DeskResult> {
  const camp = id(f, "camp"), rider = id(f, "rider"), leave = text(f, "step") === "leave";
  if (!camp || !rider) return STALE;
  if (leave && !ticked(f, "sure")) return wrong("Tick the box to give up the place.");
  const sent = await send<string>("club_camp_join", { p_camp: camp, p_rider: rider, p_horse: maybe(f, "horse"), p_note: maybe(f, "note"), p_leave: leave }, CLUB_WORDS);
  const done = leave ? "Taken off this camp." : sent.ok && sent.data === "waiting" ? "The camp is full. You're in the waiting line." : "You have a place.";
  return told(sent, done, "/clubs");
}
