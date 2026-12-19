"use server";
import { socialLimits } from "../config/limits";
import { CAP_LONG, CAP_MESSAGE } from "../config/caps";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { REASON_LABEL, REPORT_REASONS, safeBack } from "@features/trust-safety";
import { NOTIF_CATEGORIES, appealText, isReaction, isUuid } from "../domain/social-core";
import {
  addComment, deleteComment, deletePost, reactToPost, readAllNotifications, setContactOptOut, setFollowRow, setMute, setNote, setPref,
} from "../feed/social-data";

// Server actions for the feed, notifications, member pages, safety and reporting.
export type FormState = { error?: string; done?: boolean; text?: string };

export async function commentAction(_: FormState, form: FormData): Promise<FormState> {
  const post = String(form.get("post") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, (await socialLimits()).social_comment_max_chars);
  if (!isUuid(post)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write a comment first." };
  const r = await addComment(post, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(`/feed/${post}`);
  return { done: true };
}

export async function reactAction(form: FormData) {
  const post = String(form.get("post") ?? "");
  const reaction = String(form.get("reaction") ?? "");
  const off = form.get("off") === "1";
  if (!isUuid(post) || !isReaction(reaction)) return;
  await reactToPost(post, off ? null : reaction);
  revalidatePath("/feed", "layout");
  revalidatePath("/members", "layout");
}

export async function deletePostAction(form: FormData) {
  const post = String(form.get("post") ?? "");
  if (isUuid(post)) await deletePost(post);
  revalidatePath("/feed", "layout");
  redirect("/feed");
}

export async function deleteCommentAction(form: FormData) {
  const id = String(form.get("comment") ?? "");
  const post = String(form.get("post") ?? "");
  if (isUuid(id)) await deleteComment(id);
  revalidatePath(`/feed/${isUuid(post) ? post : ""}`);
}

export async function readAllAction() {
  await readAllNotifications();
  revalidatePath("/notifications");
}

// ---- follow, mute and notes on a member page ----
export async function followMemberAction(form: FormData) {
  const id = String(form.get("user") ?? "");
  const on = form.get("on") === "1";
  if (isUuid(id)) await setFollowRow("member", id, on);
  revalidatePath("/members", "layout");
  revalidatePath("/feed", "layout");
  redirect(safeBack(form.get("back"), "/feed"));
}

export async function muteAction(form: FormData) {
  const kind = form.get("kind") === "profile" ? "profile" : "member";
  const id = String(form.get("id") ?? "");
  const on = form.get("on") === "1";
  if (isUuid(id)) await setMute(kind, id, on);
  revalidatePath("/", "layout");
  redirect(safeBack(form.get("back"), "/safety"));
}

export async function noteAction(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  const kind = String(form.get("kind") ?? "member");
  const note = String(form.get("note") ?? "").slice(0, (await socialLimits()).social_note_max_chars);
  if (!isUuid(id) || !["member", "profile", "animal"].includes(kind)) return { error: "Reload the page and try again." };
  const r = await setNote(kind as "member" | "profile" | "animal", id, note);
  if (!r.ok) return { error: r.missing ? "Private notes aren't switched on yet. Nothing was saved." : "Your note didn't save. Try again.", text: note };
  revalidatePath("/members", "layout");
  return { done: true, text: note };
}

// ---- notification settings, who has me ----
export async function prefsAction(_: FormState, form: FormData): Promise<FormState> {
  const errors: string[] = [];
  for (const cat of Object.keys(NOTIF_CATEGORIES)) {
    if (!form.has(`seen-${cat}`)) continue;
    const inApp = cat === "safety" ? true : form.get(`app-${cat}`) === "on";
    const email = form.get(`email-${cat}`) === "on";
    const r = await setPref(cat, inApp, email);
    if (!r.ok) errors.push(r.missing ? "missing" : cat);
  }
  if (errors.includes("missing")) return { error: "Notification settings aren't switched on yet. Nothing was saved." };
  if (errors.length) return { error: "Some settings didn't save. Try again." };
  revalidatePath("/notifications/settings");
  return { done: true };
}

export async function optOutAction(_: FormState, form: FormData): Promise<FormState> {
  const on = form.get("on") === "1";
  const r = await setContactOptOut(on);
  if (!r.ok) return { error: r.missing ? "This isn't switched on yet. Nothing changed." : "That didn't go through. Try again." };
  revalidatePath("/safety/who-has-me");
  return { done: true };
}

// ---- hidden post or comment: appeal goes to support as a ticket ----
export async function appealAction(_: FormState, form: FormData): Promise<FormState> {
  const kind = form.get("kind") === "comment" ? "comment" : "post";
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "other");
  const note = String(form.get("note") ?? "").slice(0, CAP_MESSAGE);
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  const sb = await supabaseServer();
  try {
    const { error } = await sb.rpc("support_ticket_create", {
      p_topic: "safety", p_subject: `Appeal: my hidden ${kind}`,
      p_body: appealText(kind, id, REASON_LABEL[reason] ?? "Something else", note), p_page_url: kind === "post" ? `/feed/${id}` : null,
    });
    if (error) return { error: (error.message ?? "").includes("HG_TICKET_LIMIT") ? "You've written to support a lot today. Email support@horsegpt.com instead." : "Your appeal didn't send. Try again." };
  } catch {
    return { error: "Your appeal didn't send. Check your signal and try again." };
  }
  return { done: true };
}

// ---- reporting a post, comment, message or member (report_item takes all of these) ----
const KINDS = ["post", "comment", "message", "member"] as const;
export async function reportSocialAction(_: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind") ?? "");
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, CAP_LONG);
  if (!(KINDS as readonly string[]).includes(kind) || !isUuid(id)) return { error: "That couldn't be reported. Reload the page and try again." };
  if (!REPORT_REASONS.some(([v]) => v === reason)) return { error: "Pick a reason from the list." };
  const sb = await supabaseServer();
  try {
    const { error } = await sb.rpc("report_item", { p_kind: kind, p_id: id, p_reason: reason, p_note: note || null });
    if (error) {
      const m = error.message ?? "";
      if (m.includes("HG_REPORT_LIMIT")) return { error: "You've sent 10 reports today. You can send more tomorrow, or email support@horsegpt.com." };
      if (m.includes("HG_OWN_ITEM")) return { error: "You can't report your own post or message." };
      if (m.includes("HG_NOT_FOUND")) return { error: "That's no longer here, so there's nothing to report." };
      return { error: "The report didn't send. Try again." };
    }
  } catch {
    return { error: "The report didn't send. Check your signal and try again." };
  }
  return { done: true };
}
