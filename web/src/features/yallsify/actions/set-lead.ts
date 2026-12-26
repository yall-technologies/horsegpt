"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";

const DONE: Record<string, string> = { kept: "Kept on your contact list.", junk: "Moved to junk.", new: "Moved back to your messages." };

export async function setLead(_: DeskResult, f: FormData): Promise<DeskResult> {
  const lead = id(f, "lead"), to = text(f, "to"), done = Object.hasOwn(DONE, to) ? DONE[to] : undefined;
  if (!lead || !done) return STALE;
  return told(await send("site_lead_set", { p_lead: lead, p_status: to }), done, "/sites");
}
