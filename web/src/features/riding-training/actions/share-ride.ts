"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { NOTES_CHARS, WHAT_CHARS } from "../config/limits";
import { shareError, shareTo, hasCoach } from "../data/share-with";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CoachState = { error?: string; done?: string; logId?: string };

// A new ride with its video (already uploaded by the browser to the rider's own folder), shared with a coach.
export async function shareRide(_: CoachState, form: FormData): Promise<CoachState> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { error: "Sign in again." };
  const path = String(form.get("video_path") ?? "");
  const what = String(form.get("what") ?? "").trim().slice(0, WHAT_CHARS);
  const notes = String(form.get("notes") ?? "").trim().slice(0, NOTES_CHARS);
  const onDate = String(form.get("on_date") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, WHAT_CHARS);
  const existing = String(form.get("log_id") ?? "");
  if (!new RegExp(`^user/${auth.user.id}/coaching/[A-Za-z0-9._-]{1,120}$`).test(path)) return { error: "The video didn't upload. Try again." };
  if (!what) return { error: "Say what the ride was, for example: Pattern 4 practice." };
  const aiOnly = form.get("coach_type") === "ai";
  if (!aiOnly && !hasCoach(form)) return { error: "Search for your coach by name and tap them." };
  let logId = UUID.test(existing) ? existing : "";
  if (!logId) {
    const { data, error } = await sb.from("training_logs").insert({
      kind: "ride", what, notes: notes || null, video_path: path, ...(/^\d{4}-\d{2}-\d{2}$/.test(onDate) ? { on_date: onDate } : {}),
    }).select("id").maybeSingle();
    if (error || !data) return { error: /does not exist|schema cache/i.test(error?.message ?? "") ? "Ride videos aren't switched on yet." : "The ride didn't save. Try again." };
    logId = data.id as string;
  }
  if (aiOnly) { revalidatePath("/coaching"); redirect(`/coaching/${logId}?ai=1`); }
  const { error } = await shareTo(sb, logId, form, note);
  if (error) return { error: `${shareError(error.message)} Your ride and video are saved.`, logId };
  revalidatePath("/coaching");
  redirect(`/coaching/${logId}?shared=1${form.get("coach_type") === "both" ? "&ai=1" : ""}`);
}
