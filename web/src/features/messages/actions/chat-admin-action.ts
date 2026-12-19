"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { chatAdminTool } from "../services/chat-admin-tool";

const TOOLS = ["label", "welcome", "owner"] as const;

// Chat info forms: my tag and nickname (or someone's, for chat admins), the welcome note, and handing the chat to a
// new owner.
export async function chatAdminAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  const tool = TOOLS.find((t) => t === form.get("tool"));
  if (!isUuid(thread) || !tool) return;
  const link = String(form.get("link") ?? "");
  await chatAdminTool(tool, thread, { link: isUuid(link) ? link : null, label: String(form.get("label") ?? ""), nickname: String(form.get("nickname") ?? ""), text: String(form.get("text") ?? "") });
  revalidatePath(`/messages/${thread}/info`);
  revalidatePath(`/messages/${thread}`);
}
