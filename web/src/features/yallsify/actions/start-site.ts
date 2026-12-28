"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { PARTS, SLUG, SLUG_RULE } from "../domain/site";
import { SITE_WORDS } from "../domain/words";

export async function startSite(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), title = text(f, "title"), slug = text(f, "slug").toLowerCase();
  if (!page) return STALE;
  if (!title) return wrong("Give your website a name.");
  if (!SLUG.test(slug)) return wrong(`Check the address: ${SLUG_RULE}`);
  const r = await send("site_save", { p_page: page, p_site: null, p: { slug, title, shows: PARTS.map((p) => p.code), contact_form: true } }, SITE_WORDS);
  return told(r, "Started. Fill it in, then open it.", "/sites", `/sites/${slug}/edit`);
}
