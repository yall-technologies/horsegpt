"use server";
import { redirect } from "next/navigation";
import { isInviteToken } from "../domain/invite-token";
import { inviteJoin } from "../services/invite-join";
import { inviteOpen } from "../services/invite-open";

// "Join" on an invite link: into the chat at once, or back to the link page saying the request is waiting.
export async function inviteJoinAction(form: FormData) {
  const token = form.get("token");
  if (!isInviteToken(token)) return;
  const r = await inviteJoin(token);
  const v = await inviteOpen(token);
  if (r.ok && r.data === "active" && v) redirect(`/messages/${v.threadId}`);
  redirect(`/messages/join/${token}?state=${r.ok ? r.data : "refused"}`);
}
