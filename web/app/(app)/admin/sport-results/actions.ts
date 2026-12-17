"use server";
import { revalidatePath } from "next/cache";
import { isAdminNow } from "@/lib/data/admin";
import { decideSportResult } from "@/lib/data/sport-results";
import type { ActionResult } from "@/components/community/action-form";

const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);

// Approve or reject one member-added result. The database checks admin again and refuses the member who added it.
export async function decideSportResultAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await isAdminNow())) return { ok: false, message: "Only an admin can review results." };
  const id = uuid(f.get("id"));
  const decision = String(f.get("decision") ?? "");
  const note = String(f.get("note") ?? "").trim().slice(0, 500) || null;
  if (!id || (decision !== "approved" && decision !== "rejected")) return { ok: false, message: "Pick Approve or Reject." };
  if (decision === "rejected" && !note) return { ok: false, message: "Say why it's rejected. The member sees this." };
  const r = await decideSportResult(id, decision, note);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/admin/sport-results");
  return { ok: true, message: decision === "approved" ? "Approved. It now counts as reviewed." : "Rejected. The member can appeal once within 10 days." };
}
