"use server";
import { redirect } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { lines } from "../domain/chat-object";
import { newObject, type NewObject } from "../services/new-object";

// The new poll / checklist / event card form. Goes back to the conversation when sent.
export async function newObjectAction(_: FormState, form: FormData): Promise<FormState> {
  const thread = String(form.get("thread") ?? "");
  const kind = form.get("kind");
  const clientId = String(form.get("client_id") ?? "");
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const o: NewObject | null = kind === "poll" ? { kind, question: text("title"), options: lines(text("lines")), multi: form.get("multi") === "on" }
    : kind === "checklist" ? { kind, title: text("title"), items: lines(text("lines")) }
    : kind === "event" && isUuid(text("event")) ? { kind, eventId: text("event"), note: text("title") }
    : null;
  if (!o) return { error: "Pick what to send." };
  if (o.kind !== "event" && !text("title")) return { error: "Write the question or title first." };
  const r = await newObject(thread, o, isUuid(clientId) ? clientId : null);
  if (!r.ok) return { error: r.error };
  redirect(`/messages/${thread}`);
}
