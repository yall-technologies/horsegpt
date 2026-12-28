"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text, ticked, whole } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { PRO_WORDS } from "../domain/words";

export async function saveHorse(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), cycle = whole(f, "cycle_days");
  if (!page) return STALE;
  if (!text(f, "name")) return wrong("Type the horse's name.");
  if (cycle === "bad") return wrong("Type the days between visits as a whole number, like 42.");
  const p = { person_id: id(f, "person_id"), animal_id: id(f, "animal_id"), name: text(f, "name"), about: maybe(f, "about"), place: maybe(f, "place"), cycle_days: cycle, last_on: maybe(f, "last_on"), next_on: maybe(f, "next_on"), archived: ticked(f, "archived") };
  const r = await send<string>("pro_horse_save", { p_page: page, p_horse: id(f, "horse"), p }, PRO_WORDS);
  return told(r, "Saved.", "/pro", r.ok ? `/pro/horses/${r.data}?page=${page}` : undefined);
}
