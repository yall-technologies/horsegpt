"use server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { selfReferralBlocked } from "@features/plans-billing";
import { supabaseServer } from "@core/supabase/server";
import { correctInviter, isAdminNow, memberIdByNo, setMemberStatus } from "../server/admin";
import { resolveReport } from "../server/admin-moderation";
import { addQuestion, removeKnowledge, setQuestionActive } from "../server/admin-quality";
import { adminReplyTicket, setDataRequestStatus, setTicketStatus } from "../server/support";
import type { FormState } from "../components/reason-form";

// Every admin action checks admin status on the server first. The database checks again (is_admin()).
const BARE_5 = 5;
const BARE_8000 = 8000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO = "Only an admin can do that. Sign in again.";
const reasonOf = async (f: FormData) => {
  const r = String(f.get("reason") ?? "").trim().slice(0, 500);
  const min = await readAuditReasonMin();
  return r.length >= min ? r : null;
};

async function memberStatusAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("user_id") ?? "");
  const status = String(f.get("action") ?? "");
  const reason = await reasonOf(f);
  if (!UUID.test(id) || !["active", "frozen", "banned"].includes(status)) return { error: "Reload the page and try again." };
  if (!reason) return { error: "Write a reason that meets the audit reason minimum. It goes in the audit log." };
  const r = await setMemberStatus(id, status as "active" | "frozen" | "banned", reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/members", "layout");
  return { done: status === "active" ? "Restored. They can sign in again." : status === "frozen" ? "Account is on hold. They see a message to email support." : "Account is banned." };
}

export async function correctInviterAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("user_id") ?? "");
  const raw = String(f.get("new_inviter_no") ?? "").trim().replace(/^#/, "");
  const reason = await reasonOf(f);
  if (!UUID.test(id)) return { error: "Reload the page and try again." };
  if (!reason) return { error: "Write a reason that meets the audit reason minimum. It goes in the audit log." };
  let newId: string | null = null;
  if (raw && raw !== "0") {
    if (!/^\d{1,12}$/.test(raw)) return { error: "Type the new inviter's member number, like 12." };
    newId = await memberIdByNo(Number(raw));
    if (!newId) return { error: `No member has number #${raw}.` };
  }
  if (selfReferralBlocked(id, newId)) return { error: "A member can't be their own inviter." };
  const r = await correctInviter(id, newId, reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/members", "layout");
  return { done: "Inviter corrected and logged." };
}

async function resolveReportAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("id") ?? "");
  const action = String(f.get("action") ?? "");
  const reason = await reasonOf(f);
  if (!UUID.test(id) || !["hide", "no_action"].includes(action)) return { error: "Reload the page and try again." };
  if (!reason) return { error: "Write a reason that meets the audit reason minimum. It goes in the log." };
  const r = await resolveReport(id, action as "hide" | "no_action", reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/reports");
  revalidatePath("/admin");
  // The decided report leaves the open queue, so the confirmation shows at the top of the page.
  redirect(`/admin/reports?done=${action}&n=${r.closed}`);
}

async function revokeInviteAction(f: FormData) {
  if (!(await isAdminNow())) return;
  const id = String(f.get("id") ?? "");
  if (!UUID.test(id)) return;
  const sb = await supabaseServer();
  await sb.rpc("revoke_invite", { p_id: id });
  revalidatePath("/admin/invites");
}

async function addQuestionAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const q = String(f.get("question") ?? "").trim();
  const topic = String(f.get("topic") ?? "");
  if (q.length < BARE_5 || q.length > 500) return { error: "Type a question of 5 to 500 letters." };
  if (!/^[a-z_]{2,40}$/.test(topic)) return { error: "Pick a topic." };
  const r = await addQuestion(q, topic, f.get("expects_source") === "on");
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/answer-test");
  return { done: "Added. It runs in the next weekly test." };
}

async function questionActiveAction(f: FormData) {
  if (!(await isAdminNow())) return;
  const id = Number(f.get("id"));
  if (!Number.isInteger(id)) return;
  await setQuestionActive(id, f.get("active") === "1");
  revalidatePath("/admin/answer-test");
}

async function removeKnowledgeAction(f: FormData) {
  if (!(await isAdminNow())) return;
  const id = String(f.get("id") ?? "");
  if (!UUID.test(id)) return;
  await removeKnowledge(id);
  revalidatePath("/admin/knowledge");
}

async function ticketReplyAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("id") ?? "");
  const body = String(f.get("body") ?? "").trim();
  if (!UUID.test(id)) return { error: "Reload the page and try again." };
  if (body.length < 2 || body.length > BARE_8000) return { error: "Write a reply first." };
  const r = await adminReplyTicket(id, body);
  if (!r.ok) return { error: r.error };
  revalidatePath(`/admin/support/${id}`);
  return { done: "Reply sent. The member sees it in the app and by email." };
}

async function ticketStatusAction(f: FormData) {
  if (!(await isAdminNow())) return;
  const id = String(f.get("id") ?? "");
  const status = String(f.get("status") ?? "");
  if (!UUID.test(id) || !["open", "waiting", "closed"].includes(status)) return;
  await setTicketStatus(id, status);
  revalidatePath(`/admin/support/${id}`);
  revalidatePath("/admin/support");
}

async function dataRequestAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("id") ?? "");
  const status = String(f.get("action") ?? "");
  const reason = await reasonOf(f);
  if (!UUID.test(id) || !["in_progress", "done", "declined"].includes(status)) return { error: "Reload the page and try again." };
  if (!reason) return { error: "Write what was done. It goes in the audit log." };
  const r = await setDataRequestStatus(id, status, reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/data-requests");
  return { done: status === "done" ? "Marked done." : status === "declined" ? "Declined and logged." : "Marked in progress." };
}
