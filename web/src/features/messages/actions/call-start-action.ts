"use server";
import { redirect } from "next/navigation";
import { isUuid } from "../domain/is-uuid";
import { isCallKind } from "../domain/call";
import { callTool } from "../services/call-tool";

// Call button: starts a call (or joins the one already live in this chat) and opens the call screen.
export async function callStartAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  const kind = form.get("kind");
  if (!isUuid(thread) || !isCallKind(kind)) return;
  const r = await callTool("start", thread, kind);
  redirect(r.ok ? `/messages/call/${r.data}` : `/messages/${thread}?call=refused`);
}
