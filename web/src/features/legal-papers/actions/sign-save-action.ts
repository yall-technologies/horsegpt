"use server";
import { isAdminNow } from "@features/admin-support/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { BOXES } from "../config/limits";
import { change } from "../data/call";
import { say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

/** Admin keeps one state's law and sign. Wording needs the page it was read on and the day. */
export async function signSaveAction(_: FormResult, f: FormData): Promise<FormResult> {
  if (!(await isAdminNow())) return say(false, "Only an admin can do that. Sign in again.");
  const reason = text(f, "reason", BOXES.reason), min = await readAuditReasonMin(), link = text(f, "source_url", BOXES.link);
  if (link && !link.startsWith("https://")) return say(false, "The link starts with https.");
  if (reason.length < min) return say(false, `Write a reason of at least ${min} letters. It goes in the audit log.`);
  const row = { cite: text(f, "cite", BOXES.line), source_url: link, sign_text: text(f, "sign_text", BOXES.sign), checked_on: text(f, "checked_on", BOXES.name) };
  return after(await change("admin_legal_notice", { p_state: text(f, "state", 2), p: row, p_reason: reason }), "Members see it now.");
}
