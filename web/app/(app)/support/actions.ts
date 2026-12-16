"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@/lib/supabase/server";
import { createDataRequest, createTicket, replyTicket, TOPICS, type DataKind } from "@/lib/data/support";

export type SendState = { error?: string; missing?: boolean; sentId?: string; done?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function sendTicket(_: SendState, f: FormData): Promise<SendState> {
  if (!(await getMe())) return { error: "Sign in again, then send. Your words are still here." };
  const topic = String(f.get("topic") ?? "");
  const message = String(f.get("message") ?? "").trim();
  const page = String(f.get("page") ?? "").trim().slice(0, 300);
  if (!TOPICS.some(([v]) => v === topic)) return { error: "Pick what it's about." };
  if (message.length < 5) return { error: "Tell us a little more: what you tried and what happened." };
  if (message.length > 5000) return { error: "That's over 5,000 letters. Shorten it a little, or send it in two messages." };
  const r = await createTicket(topic, message, /^\/(?!\/)/.test(page) ? page : null);
  if (!r.ok) return { error: r.error, missing: r.missing };
  revalidatePath("/support");
  return { sentId: r.id };
}

export async function replyAsMember(_: SendState, f: FormData): Promise<SendState> {
  if (!(await getMe())) return { error: "Sign in again, then send. Your words are still here." };
  const id = String(f.get("id") ?? "");
  const body = String(f.get("body") ?? "").trim();
  if (!UUID.test(id)) return { error: "Reload the page and try again." };
  if (body.length < 2 || body.length > 5000) return { error: "Write your reply first." };
  const r = await replyTicket(id, body);
  if (!r.ok) return { error: r.error, missing: r.missing };
  revalidatePath(`/support/${id}`);
  return { done: "Sent. We'll answer here and by email." };
}

export async function askForData(_: SendState, f: FormData): Promise<SendState> {
  if (!(await getMe())) return { error: "Sign in again, then send." };
  const kind = String(f.get("kind") ?? "") as DataKind;
  const note = String(f.get("note") ?? "").trim().slice(0, 2000) || null;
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
