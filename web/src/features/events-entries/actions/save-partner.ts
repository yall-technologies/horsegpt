"use server";
import { requireStaff } from "../data/staff";
import { change } from "../data/call";
import { after } from "../services/after";
import { MIN_NAME, say, id, text, TEXT, type FormResult } from "../domain/form";

const PAGE = "/admin/events";

export async function savePartnerAction(_: FormResult, f: FormData): Promise<FormResult> {
  await requireStaff();
  const name = text(f, "name", TEXT.short), site = text(f, "site", TEXT.long), share = text(f, "share");
  if (name.length < MIN_NAME) return say(false, "Type the partner's name.");
  if (site && !site.startsWith("https://")) return say(false, "The web address has to start with https://");
  const percent = Number(share);
  if (!share || !(percent >= 0 && percent <= 100)) return say(false, "Type our share as a number from 0 to 100.");
  const r = await change("admin_video_partner_save", { p_id: id(f, "id"), p_name: name, p_site: site || null, p_share: percent, p_on: f.get("on") === "1" });
  return after(r, "Video partner saved.", PAGE);
}
