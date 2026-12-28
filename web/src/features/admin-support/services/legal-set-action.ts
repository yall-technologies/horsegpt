"use server";
import type { FormState } from "../components/reason-form";
import { isUuid } from "../domain/member-look-words";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

const DONE: Record<string, string> = {
  in_review: "Saved. Marked in review.",
  done: "Saved. Marked done.",
  refused: "Saved. Marked refused. Answer them from the support mailbox.",
  spam: "Saved. Marked as spam.",
};

export async function legalSetAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const id = String(f.get("id") ?? "");
  const status = String(f.get("action") ?? "");
  const done = DONE[status];
  if (!isUuid(id) || !done) return { error: "Reload the page and try again." };
  return staffSave("admin_legal_set", { p_id: id, p_status: status, p_note: r.reason }, { path: "/admin/legal", done });
}
