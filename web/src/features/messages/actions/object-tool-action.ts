"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { objectTool } from "../services/object-tool";

const TOOLS = ["vote", "close", "tick", "untick", "add"] as const;

// Vote, close a poll, tick or add a checklist item. The database checks who may.
export async function objectToolAction(form: FormData) {
  const id = String(form.get("id") ?? "");
  const thread = String(form.get("thread") ?? "");
  const tool = TOOLS.find((t) => t === form.get("tool"));
  if (!isUuid(id) || !tool) return;
  const options = form.getAll("option").map(String).filter(isUuid);
  await objectTool(tool, id, { options, label: String(form.get("label") ?? "") });
  if (isUuid(thread)) revalidatePath(`/messages/${thread}`);
}
