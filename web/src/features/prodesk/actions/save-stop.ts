"use server";
import { send, told } from "@core/desk/call";
import { id, list, maybe, text, ticked, whole } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { dayTitle, isYmd } from "@/lib/care-dates";
import { PRO_WORDS } from "../domain/words";

export async function saveStop(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), stop = id(f, "stop"), day = text(f, "day"), minutes = whole(f, "minutes"), horses = list(f, "horse_ids");
  if (!page || !stop) return STALE;
  if (!isYmd(day)) return wrong("Pick the day.");
  if (minutes === "bad") return wrong("Type the minutes as a whole number, like 45.");
  const p = { day, starts_at: maybe(f, "starts_at"), minutes, person_id: id(f, "person_id"), horse_ids: horses, place: maybe(f, "place"), note: maybe(f, "note") };
  if (!horses.length && !p.person_id && !p.place) return wrong("Pick a horse or a person, or type a place.");
  const r = await send("pro_stop_save", { p_page: page, p_stop: stop, p }, PRO_WORDS);
  return ticked(f, "change") ? told(r, "Saved.", "/pro", `/pro?page=${page}&day=${day}`) : told(r, `Added to ${dayTitle(day)}.`, "/pro");
}
