"use server";
import { redirect } from "next/navigation";
import { send, told } from "@core/desk/call";
import { id, list, maybe, text, ticked } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { readBlocks } from "../domain/read-blocks";
import { oneBreak, SLUG, SLUG_RULE } from "../domain/site";
import { SITE_WORDS } from "../domain/words";

export async function saveSite(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), site = id(f, "site"), title = text(f, "title"), slug = text(f, "slug").toLowerCase();
  if (!page || !site) return STALE;
  if (!title) return wrong("Give your website a name.");
  if (!SLUG.test(slug)) return wrong(`Check the address: ${SLUG_RULE}`);
  const blocks = readBlocks(f);
  if (blocks.some((b) => b.title && !b.body)) return wrong("Add words under every heading, or remove that part.");
  const p = {
    slug, title, tagline: maybe(f, "tagline"), look: maybe(f, "look"), blocks, phone: maybe(f, "phone"), email: maybe(f, "email"),
    address: maybe(f, "address"), hours: maybe(f, "hours") && oneBreak(text(f, "hours")), shows: list(f, "shows"), contact_form: ticked(f, "contact_form"),
  };
  const said = told(await send("site_save", { p_page: page, p_site: site, p }, SITE_WORDS), "Saved.", "/sites");
  if (said?.ok && slug !== text(f, "was")) redirect(`/sites/${slug}/edit`);
  return said;
}
