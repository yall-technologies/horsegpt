"use server";
import { send, told } from "@core/desk/call";
import { id, ticked } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";

export async function publishSite(_: DeskResult, f: FormData): Promise<DeskResult> {
  const site = id(f, "site"), on = ticked(f, "on");
  if (!site) return STALE;
  return told(await send("site_publish", { p_site: site, p_on: on }), on ? "Your website is open." : "Taken down. Visitors can't see it.", "/sites");
}
