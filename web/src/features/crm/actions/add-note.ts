"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CRM_WORDS } from "../domain/words";

export async function addNote(_: DeskResult, f: FormData): Promise<DeskResult> {
  const person = id(f, "person");
  if (!person) return STALE;
  if (!text(f, "body")) return wrong("Write what happened.");
  const r = await send("crm_note_add", { p_person: person, p_kind: text(f, "kind"), p_body: text(f, "body"), p_next_on: maybe(f, "next_on"), p_next_what: maybe(f, "next_what") }, CRM_WORDS);
  return told(r, "Note added.", "/crm");
}
