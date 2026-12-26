"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text, ticked } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { splitTags } from "../domain/tags";
import { CRM_WORDS } from "../domain/words";

export async function savePerson(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), person = id(f, "person");
  if (!page || !person) return STALE;
  if (f.has("name") && !text(f, "name")) return wrong("Type their name.");
  // Every box is sent each time: what is left out is cleared.
  const p = { name: maybe(f, "name"), phone: maybe(f, "phone"), email: maybe(f, "email"), stage: text(f, "stage"), tags: splitTags(text(f, "tags")), about: maybe(f, "about"), do_not_contact: ticked(f, "do_not_contact"), next_on: maybe(f, "next_on"), next_what: maybe(f, "next_what") };
  return told(await send("crm_save", { p_page: page, p_person: person, p }, CRM_WORDS), "Saved.", "/crm");
}
