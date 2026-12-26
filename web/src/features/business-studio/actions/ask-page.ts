"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { STUDIO_WORDS } from "../domain/words";

export async function askPage(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), question = text(f, "question");
  if (!page) return STALE;
  if (!question) return wrong("Type your question first.");
  return told(await send("page_ask", { p_page: page, p_question: question }, STUDIO_WORDS), "Sent. You'll get a notice when they answer.", "/profiles");
}
