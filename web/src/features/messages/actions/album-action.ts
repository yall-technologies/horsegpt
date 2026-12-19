"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "../domain/is-uuid";
import { albumTool } from "../services/album-tool";

// Make an album (then open it), add a photo or video to one, or take one out. The database checks who may.
export async function albumAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  const album = String(form.get("album") ?? "");
  const tool = form.get("tool");
  if (!isUuid(thread)) return;
  if (tool === "create") {
    const r = await albumTool("create", { thread, name: String(form.get("name") ?? "").trim() });
    if (r.ok) redirect(`/messages/${thread}/media/albums/${r.data}`);
    return;
  }
  if (!isUuid(album) || (tool !== "add" && tool !== "remove")) return;
  const message = String(form.get("message") ?? "");
  await albumTool(tool, { album, message: isUuid(message) ? message : undefined, path: String(form.get("path") ?? "") });
  revalidatePath(`/messages/${thread}/media`);
  revalidatePath(`/messages/${thread}/media/albums/${album}`);
}
