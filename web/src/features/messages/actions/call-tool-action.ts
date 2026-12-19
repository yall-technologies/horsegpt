"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { callTool } from "../services/call-tool";

const TOOLS = ["join", "leave", "decline", "hand_up", "hand_down"] as const;

// Answer, hang up, decline or raise a hand. Leaving and declining go back to the conversation.
export async function callToolAction(form: FormData) {
  const id = String(form.get("call") ?? "");
  const thread = String(form.get("thread") ?? "");
  const tool = TOOLS.find((t) => t === form.get("tool"));
  if (!isUuid(id) || !tool) return;
  await callTool(tool, id);
  if ((tool === "leave" || tool === "decline") && isUuid(thread)) redirect(`/messages/${thread}`);
  revalidatePath(`/messages/call/${id}`);
}
