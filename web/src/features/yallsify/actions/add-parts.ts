"use server";
import { redirect } from "next/navigation";
import { send, told } from "@core/desk/call";
import { list, maybe, text, ticked } from "@core/desk/form";
import { liveNumbers } from "@core/policy/live";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { mySite } from "../data/my-site";
import { readBlocks } from "../domain/read-blocks";

/** Puts the ticked parts of an old page after the ones the website already has. The rest of the website stays as it is. */
export async function addParts(_: DeskResult, f: FormData): Promise<DeskResult> {
  const found = await mySite(text(f, "slug"));
  if (found.state !== "ok") return STALE;
  const { site } = found, picked = new Set(list(f, "pick").map(Number));
  const more = readBlocks(f).filter((_b, i) => picked.has(i)), blocks = [...site.blocks, ...more];
  // What the website already has stays, and a phone or email found is only taken with its own tick.
  const newly = (key: "phone" | "email") => (!site[key] && ticked(f, `take_${key}`) ? maybe(f, key) : null), newPhone = newly("phone"), newEmail = newly("email");
  const phone = site.phone ?? newPhone, email = site.email ?? newEmail;
  if (!more.length && !newPhone && !newEmail) return wrong("Tick at least one part to bring in.");
  const { site_blocks_max: max } = await liveNumbers(["site_blocks_max"]);
  if (blocks.length > max) return wrong(`A website holds ${max} parts and yours has ${site.blocks.length}. Tick fewer.`);
  const { slug, title, tagline, look, address, hours, shows, contact_form } = site;
  const said = told(await send("site_save", { p_page: site.page_id, p_site: site.id, p: { slug, title, tagline, look, blocks, phone, email, address, hours, shows, contact_form } }), "Added.", "/sites");
  if (said?.ok) redirect(`/sites/${slug}/edit?brought=${Date.now()}#words`);
  return said;
}
