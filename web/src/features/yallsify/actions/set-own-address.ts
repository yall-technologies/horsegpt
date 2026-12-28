"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { ownAddress } from "../domain/own-address";
import { SITE_WORDS } from "../domain/words";

export async function setOwnAddress(_: DeskResult, f: FormData): Promise<DeskResult> {
  const site = id(f, "site"), typed = text(f, "domain"), domain = ownAddress(typed);
  if (!site) return STALE;
  if (typed && !domain) return wrong("Type an address like your-ranch.com.");
  return told(await send("site_domain_ask", { p_site: site, p_domain: domain }, SITE_WORDS), domain ? "Saved. Now prove it's yours." : "Taken off.", "/sites");
}
