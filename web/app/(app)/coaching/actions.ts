"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type CoachState = { error?: string; done?: string; logId?: string };

function shareError(m: string): string {
  if (m.includes("HG_NO_MEMBER")) return "No member has that number. Check it on your coach's member page.";
  if (m.includes("HG_SELF")) return "That's your own member number. Enter your coach's number.";
  if (m.includes("youth_rule")) return "Riders under 18 can share only with people they follow or ride with on a team. Follow your coach first.";
  if (m.includes("HG_COACH_NOT_ALLOWED")) return "You can't share with this member.";
  if (m.includes("HG_SHARE_LIMIT")) return "You've shared a lot today. Try again tomorrow.";
  if (m.includes("HG_NO_VIDEO")) return "Add a video to this ride first.";
  return "It didn't share. Try again.";
}

// A new ride with its video (already uploaded by the browser to the rider's own folder), shared with a coach.
export async function shareRide(_: CoachState, form: FormData): Promise<CoachState> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { error: "Sign in again." };
  const path = String(form.get("video_path") ?? "");
  const what = String(form.get("what") ?? "").trim().slice(0, 500);
  const notes = String(form.get("notes") ?? "").trim().slice(0, 4000);
  const onDate = String(form.get("on_date") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 500);
  const existing = String(form.get("log_id") ?? "");
  if (!new RegExp(`^user/${auth.user.id}/coaching/[A-Za-z0-9._-]{1,120}$`).test(path)) return { error: "The video didn't upload. Try again." };
  if (!what) return { error: "Say what the ride was, for example: Pattern 4 practice." };
  if (!hasCoach(form)) return { error: "Pick your coach by name, or type their member number." };
  let logId = UUID.test(existing) ? existing : "";
  if (!logId) {
    const { data, error } = await sb.from("training_logs").insert({
      kind: "ride", what, notes: notes || null, video_path: path, ...(/^\d{4}-\d{2}-\d{2}$/.test(onDate) ? { on_date: onDate } : {}),
    }).select("id").maybeSingle();
    if (error || !data) return { error: /does not exist|schema cache/i.test(error?.message ?? "") ? "Ride videos aren't switched on yet." : "The ride didn't save. Try again." };
    logId = data.id as string;
  }
  const { error } = await shareTo(sb, logId, form, note);
  if (error) return { error: `${shareError(error.message)} Your ride and video are saved.`, logId };
  revalidatePath("/coaching");
  redirect(`/coaching/${logId}?shared=1`);
}

// The coach is picked by name (public handle) or typed as a member number.
async function shareTo(sb: Awaited<ReturnType<typeof supabaseServer>>, log: string, form: FormData, note: string) {
  const handle = String(form.get("coach_handle") ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const coachNo = String(form.get("coach_no") ?? "").replace(/[^0-9]/g, "");
  if (handle) return sb.rpc("coaching_share_handle", { p_log: log, p_handle: handle, p_note: note || null });
  return sb.rpc("coaching_share", { p_log: log, p_coach_no: Number(coachNo), p_note: note || null });
}
function hasCoach(form: FormData) {
  return Boolean(String(form.get("coach_handle") ?? "").trim() || String(form.get("coach_no") ?? "").replace(/[^0-9]/g, ""));
}

// Share an existing ride with another coach.
export async function shareWithCoach(_: CoachState, form: FormData): Promise<CoachState> {
  const log = String(form.get("log") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 500);
  if (!UUID.test(log)) return { error: "Reload and try again." };
  if (!hasCoach(form)) return { error: "Pick your coach by name, or type their member number." };
  const sb = await supabaseServer();
  const { error } = await shareTo(sb, log, form, note);
  if (error) return { error: shareError(error.message) };
  revalidatePath(`/coaching/${log}`);
  return { done: "Shared. Your coach gets a notice." };
}

export async function stopSharing(form: FormData) {
  const share = String(form.get("share") ?? "");
  const log = String(form.get("log") ?? "");
  if (!UUID.test(share)) return;
  const sb = await supabaseServer();
  await sb.from("video_shares").update({ revoked_at: new Date().toISOString() }).eq("id", share);
  revalidatePath(`/coaching/${log}`);
  revalidatePath("/coaching");
}

// A comment at a time in the video (coach or rider).
export async function addVideoComment(_: CoachState, form: FormData): Promise<CoachState> {
  const log = String(form.get("log") ?? "");
  const atMs = Math.max(0, Math.min(24 * 3600_000, Math.round(Number(form.get("at_ms") ?? 0)) || 0));
  const body = String(form.get("body") ?? "").trim().slice(0, 2000);
  if (!UUID.test(log)) return { error: "Reload and try again." };
  if (!body) return { error: "Write a comment first." };
  const sb = await supabaseServer();
  const { error } = await sb.from("video_comments").insert({ training_log_id: log, at_ms: atMs, body });
  if (error) return { error: /row-level/i.test(error.message) ? "You can't comment on this ride any more." : "The comment didn't save. Try again." };
  revalidatePath(`/coaching/${log}`);
  return { done: "Comment added." };
}

export type CoachHit = { handle: string; name: string; place: string };

// Find a coach by name (any member: there is no coach flag yet). The member number is filled in for them.
export async function findCoaches(q: string): Promise<{ hits: CoachHit[]; error?: string }> {
  const term = q.trim().slice(0, 80);
  if (term.length < 2) return { hits: [] };
  const { findPeople } = await import("@/lib/data/profiles");
  const r = await findPeople(term);
  if (r.members.state === "error") return { hits: [], error: "Search didn't work. Check your signal and try again." };
  return { hits: r.members.rows.filter((m) => m.handle).slice(0, 8).map((m) => ({ handle: m.handle as string, name: m.display_name, place: [m.city, m.residence_state].filter(Boolean).join(", ") })) };
}
