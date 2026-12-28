"use server";
import { send, told } from "@core/desk/call";
import { cents, id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { minutesFrom } from "../domain/format";
import { isMoney } from "../domain/kinds";
import { CLUB_WORDS } from "../domain/words";

/** One line in a record book, or a service entry when there is no book. */
export async function addEntry(_: DeskResult, f: FormData): Promise<DeskResult> {
  const rider = id(f, "rider"), kind = text(f, "kind"), day = maybe(f, "day"), what = text(f, "what");
  if (!rider) return STALE;
  if (!day) return wrong("Pick the day.");
  if (!what) return wrong("Type what happened.");
  const minutes = minutesFrom(text(f, "hours")), amount = isMoney(kind) ? cents(f, "amount") : null;
  if (minutes === "bad") return wrong("Type hours like 2 or 1.5.");
  if ((kind === "hours" || kind === "service") && !minutes) return wrong("How many hours?");
  if (isMoney(kind) && (amount === "bad" || !amount)) return wrong("Type the dollars like 25 or 25.50.");
  const p = { kind, day, what, minutes: isMoney(kind) ? null : minutes, cents: amount, place: maybe(f, "place") };
  return told(await send("club_entry_add", { p_rider: rider, p_project: id(f, "project"), p }, CLUB_WORDS), "Added.", "/clubs");
}
