"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, told } from "../data/form";
import { linkAddress } from "../domain/links";

/** Saves the whole list of links on my page, or on a page I speak for. An empty row is left out. */
export async function saveLinks(_: ActionResult, form: FormData): Promise<ActionResult> {
  const page = field(form, "page"), list = (key: string) => form.getAll(key).map((v) => String(v).trim()), kinds = list("kind"), labels = list("label"), urls = list("url");
  const rows = labels.flatMap((label, i) => (urls[i] ? [{ kind: kinds[i] ?? "link", label, url: linkAddress(kinds[i] ?? "link", urls[i] ?? "") }] : []));
  if (rows.some((r) => !r.label)) return { ok: false, message: "Give each link a name." };
  return told(await send("links_save", { p_page: isUuid(page) ? page : null, p_links: rows }), "Saved.");
}
