"use server";
import { send, told } from "@core/desk/call";
import { id, ticked } from "@core/desk/form";
import { siteSeen } from "../data/page-private";
import { STALE, type DeskResult } from "@core/desk/result";

export async function publishSite(_: DeskResult, f: FormData): Promise<DeskResult> {
  const site = id(f, "site"), on = ticked(f, "on");
  if (!site) return STALE;
  const sent = await send("site_publish", { p_site: site, p_on: on });
  return told(sent, on ? (sent.ok && (await siteSeen(site)) ? "Your website is open." : "Saved, but visitors can't see it yet. Reload this screen to see why.") : "Taken down. Visitors can't see it.", "/sites");
}
