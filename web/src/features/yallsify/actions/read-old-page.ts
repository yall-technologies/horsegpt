"use server";
import { fetchPublicPage } from "@core/net";
import { send } from "@core/desk/call";
import { id, text, ticked } from "@core/desk/form";
import { liveNumbers } from "@core/policy/live";
import type { OldPageAnswer } from "../domain/old-page";
import { readHtml } from "../domain/read-html";
import { IMPORT_WORDS } from "../domain/words";

const no = (message: string): OldPageAnswer => ({ ok: false, message });

/** Reads the words of one old web page and shows them. Nothing is saved here. */
export async function readOldPage(_: OldPageAnswer, f: FormData): Promise<OldPageAnswer> {
  const site = id(f, "site"), address = text(f, "address");
  if (!site) return no("Reload the page and try again.");
  if (!address) return no("Type the address of your old website.");
  if (!ticked(f, "mine")) return no("Tick the box to say the website is yours.");
  const may = await send("site_import_take", { p_site: site }, IMPORT_WORDS);
  if (!may.ok) return no(may.error);
  const got = await fetchPublicPage(address);
  if (!got.ok) return no(got.reason);
  const { site_blocks_max } = await liveNumbers(["site_blocks_max"]);
  const page = readHtml(got.html, site_blocks_max);
  return page.parts.length ? { ok: true, from: new URL(got.url).hostname, page } : no("No words were found on that page. Some websites draw their words with a program, and those can't be read. Copy and paste them instead.");
}
