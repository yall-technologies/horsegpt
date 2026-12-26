"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { splitTags } from "../domain/tags";
import { CRM_WORDS } from "../domain/words";

export async function addPerson(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page");
  if (!page) return STALE;
  if (!text(f, "name")) return wrong("Type their name.");
  const p = { name: text(f, "name"), phone: maybe(f, "phone"), email: maybe(f, "email"), stage: text(f, "stage"), tags: splitTags(text(f, "tags")), about: maybe(f, "about"), source: "added" };
  const r = await send<string>("crm_save", { p_page: page, p_person: null, p }, CRM_WORDS);
  return told(r, "Added to your list.", "/crm", r.ok ? `/crm/person/${r.data}` : undefined);
}
