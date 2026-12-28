"use server";
import { send, told } from "@core/desk/call";
import { id, text, ticked } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";

export async function answerQuestion(_: DeskResult, f: FormData): Promise<DeskResult> {
  const question = id(f, "question"), close = ticked(f, "close"), answer = close ? "" : text(f, "answer");
  if (!question) return STALE;
  if (!close && !answer) return wrong("Type your answer first.");
  return told(await send("page_answer", { p_question: question, p_answer: answer, p_public: ticked(f, "public") }), close ? "Closed without an answer." : "Sent.", "/business/studio");
}
