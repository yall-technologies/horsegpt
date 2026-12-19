"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { comeBackTool } from "../services/come-back-tool";

// Come-back forms: Restore streak, Hide streaks, Share or Clear my note, a private note on a person, my birthday, and
// Build my year recap.
export async function comeBackAction(form: FormData) {
  const tool = String(form.get("tool") ?? "");
  const thread = String(form.get("thread") ?? "");
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const on = form.get("on") === "1";
  if (tool === "restore" && isUuid(thread)) await comeBackTool("restore", { thread });
  if (tool === "hide_streaks") await comeBackTool("hide_streaks", { on });
  if (tool === "note_set" && text("body")) await comeBackTool("note_set", { body: text("body"), audience: text("audience") || null });
  if (tool === "note_clear") await comeBackTool("note_clear", {});
  if (tool === "contact_note" && isUuid(text("user"))) await comeBackTool("contact_note", { user: text("user"), body: text("body") });
  if (tool === "birthday") {
    const [m, d] = text("date").split("-").slice(1).map(Number);
    await comeBackTool("birthday", m && d ? { month: m, day: d, on } : { month: null, on });
  }
  if (tool === "recap_build") await comeBackTool("recap_build", { year: Number(form.get("year")) });
  revalidatePath("/messages", "layout");
}
