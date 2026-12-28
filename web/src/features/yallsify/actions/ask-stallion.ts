"use server";
import { send } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { ASK_WORDS } from "../domain/words";

export async function askStallion(_: DeskResult, f: FormData): Promise<DeskResult> {
  const site = id(f, "site"), question = text(f, "question");
  if (!site) return STALE;
  if (!question) return wrong("Write your question.");
  const r = await send("yallsify_ask", { p_site: site, p_question: question }, ASK_WORDS);
  return r.ok ? { ok: true, message: "Your question was sent to the ranch." } : wrong(r.error);
}
