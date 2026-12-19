"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { call } from "../services/call";

const TOOLS = ["reply_save", "reply_remove", "keyword_save", "keyword_remove", "away", "assistant"] as const;

// Page tools forms (horsegpt.page_tool_set: the page team only): saved replies, keyword replies, away, assistant.
export async function pageToolAction(form: FormData) {
  const page = String(form.get("page") ?? "");
  const tool = TOOLS.find((t) => t === form.get("tool"));
  if (!isUuid(page) || !tool) return;
  const val = (k: string) => { const v = String(form.get(k) ?? "").trim(); return v || undefined; };
  const args = { id: val("id"), title: val("title"), body: val("body"), shortcut: val("shortcut"), keyword: val("keyword"), reply_id: val("reply_id"), on: form.get("on") === "1" };
  await call<string>("page_tool_set", { p_page: page, p_tool: tool, p_args: args });
  revalidatePath(`/messages/p/${page}/tools`);
}
