"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { REASON_LABEL, REPORT_REASONS, isMuteKind, safeBack } from "@features/trust-safety";
import { COMMENT_MAX, MESSAGE_MAX, NOTE_MAX, NOTIF_CATEGORIES, appealText, isReaction, isUuid } from "@/lib/social-core";
import {
  addComment, deleteComment, deletePost, reactToPost, readAllNotifications, setContactOptOut, setFollowRow, setMute, setNote, setPref,
} from "./social";
import { deleteMessage, sendMessage, startThread } from "./messages";

// Server actions for the feed, messages, notifications, member pages, safety and reporting.
export type FormState = { error?: string; done?: boolean; text?: string };

export async function commentAction(_: FormState, form: FormData): Promise<FormState> {
  const post = String(form.get("post") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, COMMENT_MAX);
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

// ---- messages ----
export async function sendAction(_: FormState, form: FormData): Promise<FormState> {
  const thread = String(form.get("thread") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, MESSAGE_MAX);
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write a message first." };
  const r = await sendMessage(thread, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(`/messages/${thread}`);
  return { done: true };
}

export async function startAction(_: FormState, form: FormData): Promise<FormState> {
  const to = String(form.get("to") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, MESSAGE_MAX);
  if (!isUuid(to)) return { error: "Pick who to message first." };
  if (!body) return { error: "Write a message first.", text: body };
  const me = await getMe();
  if (me?.userId === to) return { error: "That's you. Pick someone else." };
  const r = await startThread(to, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath("/messages");
  redirect(`/messages/${r.data}`);
}

export async function deleteMessageAction(form: FormData) {
  const id = String(form.get("message") ?? "");
  const thread = String(form.get("thread") ?? "");
  if (isUuid(id)) await deleteMessage(id);
  revalidatePath(`/messages/${isUuid(thread) ? thread : ""}`);
}

// ---- follow, mute and notes on a member page ----
export async function followMemberAction(form: FormData) {
  const id = String(form.get("user") ?? "");
  const kind = form.get("kind") === "event" ? "event" : "member";
  const on = form.get("on") === "1";
  if (isUuid(id)) await setFollowRow(kind, id, on);
  revalidatePath("/members", "layout");
  revalidatePath("/feed", "layout");
  redirect(safeBack(form.get("back"), "/feed"));
}

export async function muteAction(form: FormData) {
  const kind = form.get("kind");
  const id = String(form.get("id") ?? "");
  const on = form.get("on") === "1";
  if (isMuteKind(kind) && isUuid(id)) await setMute(kind, id, on);
  revalidatePath("/", "layout");
  redirect(safeBack(form.get("back"), "/safety"));
}

export async function noteAction(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  const kind = String(form.get("kind") ?? "member");
  const note = String(form.get("note") ?? "").slice(0, NOTE_MAX);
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
    const push = form.has("phones") ? form.get(`push-${cat}`) === "on" : undefined;
    const r = await setPref(cat, inApp, email, push);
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

// ---- something staff hid: the owner asks for a second look. Items hidden before second looks existed go to support as a ticket ----
export async function appealAction(_: FormState, form: FormData): Promise<FormState> {
  const asked = String(form.get("kind") ?? "");
  const kind = asked === "comment" ? "comment" : "post";
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "other");
  const note = String(form.get("note") ?? "").slice(0, 1500);
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  const sb = await supabaseServer();
  try {
    const look = await sb.rpc("second_look_ask", { p_kind: asked, p_target: id, p_note: note });
    if (look.error?.message.includes("HG_ASKED")) return { error: "You already asked about this one. We tell you when it's decided." };
    if (look.error || (!look.data && asked !== kind)) return { error: "Your appeal didn't send. Try again." };
    if (look.data) {
      revalidatePath("/safety");
      return { done: true };
    }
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

// ---- reporting a post, comment, message or member (report_item takes these) or an ad (report_ad) ----
const KINDS = ["post", "comment", "message", "member", "listing"] as const;
export async function reportSocialAction(_: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind") ?? "");
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  if (!(KINDS as readonly string[]).includes(kind) || !isUuid(id)) return { error: "That couldn't be reported. Reload the page and try again." };
  if (!REPORT_REASONS.some(([v]) => v === reason)) return { error: "Pick a reason from the list." };
  const sb = await supabaseServer();
  try {
    const { error } = kind === "listing"
      ? await sb.rpc("report_ad", { p_id: id, p_reason: reason, p_note: note || null })
      : await sb.rpc("report_item", { p_kind: kind, p_id: id, p_reason: reason, p_note: note || null });
    if (error) {
      const m = error.message ?? "";
      if (m.includes("HG_REPORT_LIMIT")) return { error: "You've sent all the reports you can today. You can send more tomorrow, or email support@horsegpt.com." };
      if (m.includes("HG_OWN_ITEM")) return { error: "You can't report something of your own." };
      if (m.includes("HG_NOT_FOUND")) return { error: "That's no longer here, so there's nothing to report." };
      return { error: "The report didn't send. Try again." };
    }
  } catch {
    return { error: "The report didn't send. Check your signal and try again." };
  }
  return { done: true };
}
