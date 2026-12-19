"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "../domain/is-uuid";
import { readTags } from "../domain/topic";
import { topicTool } from "../services/topic-tool";

// Topics page forms: "New topic" (title and tags, then into the topic) and Close / Reopen (starter or chat admin).
export async function topicAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  if (!isUuid(thread)) return;
  const topic = String(form.get("topic") ?? "");
  if (isUuid(topic)) {
    await topicTool("close", { topic, closed: form.get("closed") === "1" });
    revalidatePath(`/messages/${thread}/topics`);
    revalidatePath(`/messages/${thread}/topics/${topic}`);
    return;
  }
  const title = String(form.get("title") ?? "").trim();
  if (!title) return;
  const r = await topicTool("create", { thread, title, tags: readTags(String(form.get("tags") ?? "")) });
  revalidatePath(`/messages/${thread}/topics`);
  redirect(r.ok ? `/messages/${thread}/topics/${r.data}` : `/messages/${thread}/topics?error=1`);
}
