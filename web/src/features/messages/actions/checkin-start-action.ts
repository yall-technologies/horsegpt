"use server";
import { redirect } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { checkinTool } from "../services/checkin-tool";

// Starts a Check In with one contact and a time (sent as an exact moment from the phone's clock).
export async function checkinStartAction(_: FormState, form: FormData): Promise<FormState> {
  const contact = String(form.get("contact") ?? "");
  const due = String(form.get("due_at") ?? "");
  if (!isUuid(contact)) return { error: "Pick who to alert." };
  if (!due || Number.isNaN(Date.parse(due))) return { error: "Pick when you expect to be OK." };
  const r = await checkinTool("start", contact, { dueAt: new Date(due).toISOString(), destination: String(form.get("destination") ?? "").trim() });
  if (!r.ok) return { error: r.error };
  redirect(`/messages/checkin/${r.data}`);
}
