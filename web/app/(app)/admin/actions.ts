"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { correctInviter, isAdminNow, memberIdByNo, setMemberStatus } from "@/lib/data/admin";
import { resolveReport } from "@/lib/data/admin-moderation";
import { addQuestion, removeKnowledge, setQuestionActive } from "@/lib/data/admin-quality";
import { adminReplyTicket, setDataRequestStatus, setTicketStatus } from "@/lib/data/support";
import type { FormState } from "@/components/admin/reason-form";

// Every admin action checks admin status on the server first. The database checks again (is_admin()).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO = "Only an admin can do that. Sign in again.";
const reasonOf = (f: FormData, min = 5) => {
  const r = String(f.get("reason") ?? "").trim().slice(0, 500);
  return r.length >= min ? r : null;
};

export async function memberStatusAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("user_id") ?? "");
  const status = String(f.get("action") ?? "");
  const reason = reasonOf(f);
  if (!UUID.test(id) || !["active", "frozen", "banned"].includes(status)) return { error: "Reload the page and try again." };
  if (!reason) return { error: "Write a reason of at least 5 letters. It goes in the audit log." };
  const r = await setMemberStatus(id, status as "active" | "frozen" | "banned", reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/members", "layout");
  return { done: status === "active" ? "Restored. They can sign in again." : status === "frozen" ? "Account is on hold. They see a message to email support." : "Account is banned." };
}

export async function correctInviterAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("user_id") ?? "");
  const raw = String(f.get("new_inviter_no") ?? "").trim().replace(/^#/, "");
  const reason = reasonOf(f);
  if (!UUID.test(id)) return { error: "Reload the page and try again." };
  if (!reason) return { error: "Write a reason of at least 5 letters. It goes in the audit log." };
  let newId: string | null = null;
  if (raw && raw !== "0") {
    if (!/^\d{1,12}$/.test(raw)) return { error: "Type the new inviter's member number, like 12." };
    newId = await memberIdByNo(Number(raw));
    if (!newId) return { error: `No member has number #${raw}.` };
  }
  const r = await correctInviter(id, newId, reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/members", "layout");
  return { done: "Inviter corrected and logged." };
}

export async function resolveReportAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("id") ?? "");
  const action = String(f.get("action") ?? "");
  const reason = reasonOf(f);
  if (!UUID.test(id) || !["hide", "no_action"].includes(action)) return { error: "Reload the page and try again." };
  if (!reason) return { error: "Write a reason of at least 5 letters. It goes in the log." };
  const r = await resolveReport(id, action as "hide" | "no_action", reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/reports");
  revalidatePath("/admin");
  // The decided report leaves the open queue, so the confirmation shows at the top of the page.
  redirect(`/admin/reports?done=${action}&n=${r.closed}`);
}

export async function revokeInviteAction(f: FormData) {
  if (!(await isAdminNow())) return;
  const id = String(f.get("id") ?? "");
  if (!UUID.test(id)) return;
  const sb = await supabaseServer();
  await sb.rpc("revoke_invite", { p_id: id });
  revalidatePath("/admin/invites");
}

export async function addQuestionAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const q = String(f.get("question") ?? "").trim();
  const topic = String(f.get("topic") ?? "");
  if (q.length < 5 || q.length > 500) return { error: "Type a question of 5 to 500 letters." };
  if (!/^[a-z_]{2,40}$/.test(topic)) return { error: "Pick a topic." };
  const r = await addQuestion(q, topic, f.get("expects_source") === "on");
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/answer-test");
  return { done: "Added. It runs in the next weekly test." };
}

export async function questionActiveAction(f: FormData) {
  if (!(await isAdminNow())) return;
  const id = Number(f.get("id"));
  if (!Number.isInteger(id)) return;
  await setQuestionActive(id, f.get("active") === "1");
  revalidatePath("/admin/answer-test");
}

export async function removeKnowledgeAction(f: FormData) {
  if (!(await isAdminNow())) return;
  const id = String(f.get("id") ?? "");
  if (!UUID.test(id)) return;
  await removeKnowledge(id);
  revalidatePath("/admin/knowledge");
}

export async function ticketReplyAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("id") ?? "");
  const body = String(f.get("body") ?? "").trim();
  if (!UUID.test(id)) return { error: "Reload the page and try again." };
  if (body.length < 2 || body.length > 8000) return { error: "Write a reply first." };
  const r = await adminReplyTicket(id, body);
  if (!r.ok) return { error: r.error };
  revalidatePath(`/admin/support/${id}`);
  return { done: "Reply sent. The member sees it in the app and by email." };
}

export async function ticketStatusAction(f: FormData) {
  if (!(await isAdminNow())) return;
  const id = String(f.get("id") ?? "");
  const status = String(f.get("status") ?? "");
  if (!UUID.test(id) || !["open", "waiting", "closed"].includes(status)) return;
  await setTicketStatus(id, status);
  revalidatePath(`/admin/support/${id}`);
  revalidatePath("/admin/support");
}

export async function dataRequestAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: NO };
  const id = String(f.get("id") ?? "");
  const status = String(f.get("action") ?? "");
  const reason = reasonOf(f, 2);
  if (!UUID.test(id) || !["in_progress", "done", "declined"].includes(status)) return { error: "Reload the page and try again." };
  if (!reason) return { error: "Write what was done. It goes in the audit log." };
  const r = await setDataRequestStatus(id, status, reason);
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/data-requests");
  return { done: status === "done" ? "Marked done." : status === "declined" ? "Declined and logged." : "Marked in progress." };
}
