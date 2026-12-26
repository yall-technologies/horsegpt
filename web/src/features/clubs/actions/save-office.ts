"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function saveOffice(_: DeskResult, f: FormData): Promise<DeskResult> {
  const group = id(f, "group"), from = maybe(f, "from"), to = maybe(f, "to");
  if (!group) return STALE;
  if (!from || !to || to <= from) return wrong("Pick a first day, and a last day after it.");
  const args = { p_group: group, p_kind: text(f, "kind"), p_org: maybe(f, "org"), p_county: maybe(f, "county"), p_from: from, p_to: to };
  return told(await send("club_office_save", args, CLUB_WORDS), "Saved.", "/clubs", `/clubs/${group}`);
}
