"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getMe } from "@core/supabase/server";
import { createDataRequest, createFeedback, createTicket, replyTicket, TOPICS, type DataKind } from "../server/support";
import { appVersion, describeDevice, FEEDBACK_MAX, okShotPath } from "../domain/feedback-core";

const BARE_3 = 3;
const BARE_5 = 5;
const BARE_300 = 300;
const BARE_2000 = 2000;
const BARE_5000 = 5000;
const BARE_10000 = 10000;
export type SendState = { error?: string; missing?: boolean; sentId?: string; done?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function sendTicket(_: SendState, f: FormData): Promise<SendState> {
  if (!(await getMe())) return { error: "Sign in again, then send. Your words are still here." };
  const topic = String(f.get("topic") ?? "");
  const message = String(f.get("message") ?? "").trim();
  const page = String(f.get("page") ?? "").trim().slice(0, BARE_300);
  if (!TOPICS.some(([v]) => v === topic)) return { error: "Pick what it's about." };
  if (message.length < BARE_5) return { error: "Tell us a little more: what you tried and what happened." };
  if (message.length > BARE_5000) return { error: "That's over 5,000 letters. Shorten it a little, or send it in two messages." };
  const r = await createTicket(topic, message, /^\/(?!\/)/.test(page) ? page : null);
  if (!r.ok) return { error: r.error, missing: r.missing };
  revalidatePath("/support");
  return { sentId: r.id };
}

async function replyAsMember(_: SendState, f: FormData): Promise<SendState> {
  if (!(await getMe())) return { error: "Sign in again, then send. Your words are still here." };
  const id = String(f.get("id") ?? "");
  const body = String(f.get("body") ?? "").trim();
  if (!UUID.test(id)) return { error: "Reload the page and try again." };
  if (body.length < 2 || body.length > BARE_5000) return { error: "Write your reply first." };
  const r = await replyTicket(id, body);
  if (!r.ok) return { error: r.error, missing: r.missing };
  revalidatePath(`/support/${id}`);
  return { done: "Sent. We'll answer here and by email." };
}

async function askForData(_: SendState, f: FormData): Promise<SendState> {
  if (!(await getMe())) return { error: "Sign in again, then send." };
  const kind = String(f.get("kind") ?? "") as DataKind;
  const note = String(f.get("note") ?? "").trim().slice(0, BARE_2000) || null;
  if (!["export", "delete", "correct", "hide"].includes(kind)) return { error: "Reload the page and try again." };
  let hide: boolean | null = null;
  if (kind === "delete") {
    const h = String(f.get("hide_name") ?? "");
    if (h !== "yes" && h !== "no") return { error: "Answer the question about results pages: Yes or No." };
    hide = h === "yes";
    if (String(f.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") return { error: "Type DELETE in the box to confirm." };
  }
  if ((kind === "correct" || kind === "hide") && !note) return { error: "Tell us what to correct or which name to hide." };
  const r = await createDataRequest(kind, note, hide);
  if (!r.ok) return { error: r.error, missing: r.missing };
  revalidatePath("/support/data");
  return { done: kind === "delete" ? "Request sent. We'll email you to confirm before anything is deleted, and finish within 30 days." : "Request sent. We'll finish it within 30 days and email you." };
}

// "Send feedback" (private test). The browser uploads the screenshot itself (phone photos are bigger than a
// server action allows) and sends its path; the page, device and app version are added here.
export type FeedbackState = { error?: string; sentId?: string; shotDropped?: boolean };
export async function sendFeedback(_: FeedbackState, f: FormData): Promise<FeedbackState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again, then send. Your words are still here." };
  const text = String(f.get("text") ?? "").trim();
  if (text.length < BARE_3) return { error: "Tell us what happened first." };
  if (text.length > FEEDBACK_MAX) return { error: "That's over 4,000 letters. Shorten it a little, or send it in two parts." };
  const page = String(f.get("page") ?? "").trim().slice(0, BARE_300);
  const shot = String(f.get("screenshot") ?? "").trim();
  const screenshot = shot && okShotPath(shot, me.userId) ? shot : null;
  const w = Number(f.get("width") ?? 0), h = Number(f.get("height") ?? 0);
  const device = describeDevice((await headers()).get("user-agent") ?? "", w > 0 && w < BARE_10000 ? w : undefined, h > 0 && h < BARE_10000 ? h : undefined);
  const r = await createFeedback({ text, page: /^\/(?!\/)/.test(page) ? page : null, device, version: appVersion(process.env), screenshot });
  if (!r.ok) return { error: r.error };
  revalidatePath("/support");
  return { sentId: r.id, shotDropped: Boolean(shot) && !screenshot };
}
