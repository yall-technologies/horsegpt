"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

/** The database replaces every part of the book's front page, so the form always sends all of them. */
export async function saveProject(_: DeskResult, f: FormData): Promise<DeskResult> {
  const group = id(f, "group"), rider = id(f, "rider"), book = id(f, "project"), title = text(f, "title");
  if (!group || !rider) return STALE;
  if (title.length < 2) return wrong("Give the book a name.");
  const p = { kind: text(f, "kind"), title, animal_id: id(f, "animal_id"), from_on: maybe(f, "from_on"), to_on: maybe(f, "to_on"), goals: maybe(f, "goals"), story: maybe(f, "story") };
  if (p.from_on && p.to_on && p.to_on <= p.from_on) return wrong("The last day has to be after the first day.");
  const sent = await send<string>("club_project_save", { p_rider: rider, p_project: book, p }, CLUB_WORDS);
  return told(sent, "Saved.", "/clubs", sent.ok && !book ? `/clubs/${group}/books/${sent.data}` : undefined);
}
