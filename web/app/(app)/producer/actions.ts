"use server";
import { revalidatePath } from "next/cache";
import { applyAsProducer, claimEvent, publishEvent, respondToDispute } from "@/lib/data/community";
import type { ActionResult } from "@/components/community/action-form";

const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);
const str = (f: FormData, k: string, max = 280) => String(f.get(k) ?? "").trim().slice(0, max);

export async function applyAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const name = str(f, "name", 120);
  const site = str(f, "website", 300);
  if (name.length < 2) return { ok: false, message: "Add the name your events run under." };
  if (site && !/^https?:\/\/\S+\.\S+/.test(site)) return { ok: false, message: "The website should start with https://" };
  const r = await applyAsProducer(name, site || null, str(f, "note") || null);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/producer");
  return { ok: true, message: "Sent. Staff check producer accounts by hand, usually within a few days." };
}

export async function claimEventAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("event"));
  if (!id) return { ok: false, message: "That event wasn't found." };
  const r = await claimEvent(id, str(f, "note") || null);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/producer");
  return { ok: true, message: "Claimed. It shows under Your events once staff confirm it's yours." };
}

export async function publishAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("event"));
  if (!id) return { ok: false, message: "That event wasn't found." };
  const r = await publishEvent(id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/producer");
  return { ok: true, message: `Published. ${r.data} ${r.data === 1 ? "result is" : "results are"} now official and Producer verified.` };
}

export async function respondAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("claim"));
  const answer = str(f, "answer", 20);
  const value = str(f, "value", 200);
  const note = str(f, "note");
  if (!id || !["confirm", "correct", "comment"].includes(answer)) return { ok: false, message: "Pick an answer." };
  if (answer === "correct" && !value) return { ok: false, message: "Say what the right value is." };
  if (answer === "comment" && !note) return { ok: false, message: "Write your comment." };
  const r = await respondToDispute(id, answer as "confirm" | "correct" | "comment", value || null, note || null);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/producer");
  return { ok: true, message: "Reply sent to the reviewers and the member who filed it." };
}
