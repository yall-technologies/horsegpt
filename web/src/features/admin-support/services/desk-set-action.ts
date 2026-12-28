"use server";
import type { FormState } from "../components/reason-form";
import { isId, isUrgency, parseLabels } from "../domain/desk-view";
import { isAdminNow } from "../server/admin";
import { staffSave } from "./staff-save";

/** Who has a ticket, how urgent it is, and its labels. */
export async function setDeskAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const id = String(f.get("id") ?? "");
  const who = String(f.get("assigned") ?? "");
  const urgency = String(f.get("urgency") ?? "");
  if (!isId(id) || (who && !isId(who)) || !isUrgency(urgency)) return { error: "Reload the page and try again." };
  const labels = parseLabels(String(f.get("labels") ?? ""));
  if ("error" in labels) return labels;
  return staffSave("admin_desk_set", { p_ticket: id, p_assigned: who || null, p_urgency: urgency, p_labels: labels.labels },
    { path: `/admin/support/${id}`, done: "Saved." });
}
