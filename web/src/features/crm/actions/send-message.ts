"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { TITLE_MIN } from "../domain/limits";
import { CRM_WORDS } from "../domain/words";

export async function sendMessage(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page");
  if (!page) return STALE;
  if (text(f, "title").length < TITLE_MIN) return wrong(`Give it a title of at least ${TITLE_MIN} letters.`);
  if (!text(f, "body")) return wrong("Write your message.");
  const r = await send<number>("crm_broadcast", { p_page: page, p_title: text(f, "title"), p_body: text(f, "body"), p_link: maybe(f, "link") }, CRM_WORDS);
  return told(r, r.ok ? `Sent. People who got it: ${r.data}.` : "Sent.", "/crm");
}
