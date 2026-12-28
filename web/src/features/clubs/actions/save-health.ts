"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text, ticked } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

// A name or number shorter than this can't reach anybody.
const CALL_MIN = 3;

export async function saveHealth(_: DeskResult, f: FormData): Promise<DeskResult> {
  const rider = id(f, "rider"), first = text(f, "call_first");
  if (!rider) return STALE;
  if (first.length < CALL_MIN) return wrong("Say who to call first, with a phone number.");
  const p = { allergies: maybe(f, "allergies"), medicines: maybe(f, "medicines"), conditions: maybe(f, "conditions"), doctor: maybe(f, "doctor"), call_first: first, call_next: maybe(f, "call_next"), care_ok: ticked(f, "care_ok") };
  return told(await send("club_health_save", { p_rider: rider, p }, CLUB_WORDS), "Health form saved.", "/clubs");
}
