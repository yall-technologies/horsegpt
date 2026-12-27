"use server";
import { isAdminNow } from "@features/admin-support/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { BOXES } from "../config/limits";
import { change } from "../data/call";
import { say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

/** Admin changes one contract. New wording is a draft again until an attorney reads it. */
export async function templateSaveAction(_: FormResult, f: FormData): Promise<FormResult> {
  if (!(await isAdminNow())) return say(false, "Only an admin can do that. Sign in again.");
  const reason = text(f, "reason", BOXES.reason), min = await readAuditReasonMin(), name = text(f, "name", BOXES.name), summary = text(f, "summary", BOXES.line);
  if (!name || !summary) return say(false, "Fill in the name and what it's for.");
  if (reason.length < min) return say(false, `Write a reason of at least ${min} letters. It goes in the audit log.`);
  const row = { name, summary, body: text(f, "body", BOXES.body), enabled: f.get("enabled") === "1", attorney_ok_on: text(f, "attorney_ok_on", BOXES.name) };
  return after(await change("admin_legal_template", { p_key: text(f, "key", BOXES.name), p: row, p_reason: reason }), "Members see it now.");
}
