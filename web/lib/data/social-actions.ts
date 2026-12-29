"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { REASON_LABEL, REPORT_REASONS, isMuteKind, safeBack } from "@features/trust-safety";
import { NOTE_MAX, NOTIF_CATEGORIES, appealText, type FollowSaid, isReaction, isUuid } from "@/lib/social-core";
import {
  reactToPost, readAllNotifications, setContactOptOut, setFollowRow, setMute, setNote, setPref,
} from "./social";

// Server actions for the feed, messages, notifications, member pages, safety and reporting.
export type FormState = { error?: string; done?: boolean; text?: string };

export async function reactAction(form: FormData) {
  const post = String(form.get("post") ?? "");
  const reaction = String(form.get("reaction") ?? "");
  const off = form.get("off") === "1";
  if (!isUuid(post) || !isReaction(reaction)) return;
  await reactToPost(post, off ? null : reaction);
  revalidatePath("/feed", "layout");
  for (const path of ["/members", "/profiles", "/groups"]) revalidatePath(path, "layout");
}

export async function readAllAction() {
  await readAllNotifications();
  revalidatePath("/notifications");
}

// ---- follow, mute and notes on a member page ----
export async function followMemberAction(_: FollowSaid, form: FormData): Promise<FollowSaid> {
  const id = String(form.get("user") ?? "");
  const kind = form.get("kind") === "event" ? "event" : "member";
  const on = form.get("on") === "1";
  const done = isUuid(id) ? await setFollowRow(kind, id, on) : null;
  if (done && !done.ok) return { error: done.error };
  revalidatePath("/members", "layout");
  revalidatePath("/feed", "layout");
  revalidatePath("/people");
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

// ---- reporting a post, comment, message or member (report_item takes these), an ad (report_ad) or an update from a page (page_update_report) ----
const KINDS = ["post", "comment", "message", "member", "listing", "page_update"] as const;
export async function reportSocialAction(_: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind") ?? "");
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  if (!(KINDS as readonly string[]).includes(kind) || !isUuid(id)) return { error: "That couldn't be reported. Reload the page and try again." };
  if (!REPORT_REASONS.some(([v]) => v === reason)) return { error: "Pick a reason from the list." };
  const sb = await supabaseServer();
  try {
    const { error } = kind === "listing" ? await sb.rpc("report_ad", { p_id: id, p_reason: reason, p_note: note || null })
      : kind === "page_update" ? await sb.rpc("page_update_report", { p_id: id, p_reason: reason, p_note: note || null })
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
