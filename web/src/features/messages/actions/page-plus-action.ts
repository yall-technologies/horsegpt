"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "../domain/is-uuid";
import { questionChoices } from "../domain/question-choices";
import { pagePlusTool } from "../services/page-plus-tool";

// Page channel forms: Ask a question (choices one per line, or open), Answer, Close, New QR code, Suggest a post, and
// the team's Post or Decline on a suggestion.
export async function pagePlusAction(form: FormData) {
  const tool = String(form.get("tool") ?? "");
  const page = String(form.get("page") ?? "");
  const id = String(form.get("id") ?? "");
  const text = String(form.get("text") ?? "").trim();
  if (!isUuid(page)) return;
  const back = `/messages/p/${page}`;
  if (tool === "ask" && text) {
    await pagePlusTool("ask", { page, text, choices: questionChoices(String(form.get("choices") ?? "")) });
  }
  if (tool === "answer" && isUuid(id)) {
    const c = form.get("choice");
    await pagePlusTool("answer", { question: id, choice: c === null ? null : Number(c), text });
  }
  if (tool === "close" && isUuid(id)) await pagePlusTool("close", { question: id });
  if (tool === "qr") await pagePlusTool("qr", { page, fresh: true });
  if (tool === "suggest" && text) {
    const r = await pagePlusTool("suggest", { page, text });
    redirect(`${back}?suggested=${r.ok ? "1" : "0"}`);
  }
  if (tool === "decide" && isUuid(id)) await pagePlusTool("decide", { id, post: form.get("post") === "1", text: text || undefined });
  revalidatePath(back, "layout");
}
